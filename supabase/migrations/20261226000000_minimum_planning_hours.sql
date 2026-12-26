-- Zero retains the original continuous-coverage lock and punch-only status.
alter table public.attendance_config add column if not exists minimum_planning_hours
  numeric(4,2) not null default 0 check (minimum_planning_hours between 0 and 23.98);

-- Merge intervals so even overlapping legacy slots cannot double count time.
create or replace function public.planned_minutes(p_user uuid, p_date date)
returns integer language sql stable security definer set search_path = public as $$
  with spans as (
    select range_agg(tsrange(p_date + start_time, p_date + end_time, '[)')) as times
    from public.planning_slots
    where user_id=p_user and plan_date=p_date and kind='day' and end_time > start_time
  )
  select coalesce(floor(sum(extract(epoch from (upper(r)-lower(r)))) / 60),0)::integer
  from spans cross join lateral unnest(times) as r;
$$;
revoke all on function public.planned_minutes(uuid,date) from public;

create or replace function public.planning_day_fully_planned(p_user uuid, p_date date)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  pcfg public.planning_config;
  required_minutes integer;
  cur time;
  r record;
begin
  select * into pcfg from public.planning_config where id;
  if not found then return true; end if;
  select ceil(minimum_planning_hours*60) into required_minutes
    from public.attendance_config where id;
  if required_minutes > 0 then
    return public.planned_minutes(p_user,p_date) >= required_minutes;
  end if;
  cur := pcfg.day_start;
  for r in
    select start_time, end_time from public.planning_slots
    where user_id = p_user and plan_date = p_date and kind = 'day'
      and start_time is not null and end_time is not null and end_time > start_time
    order by start_time
  loop
    if r.start_time > cur then return false; end if; -- gap in coverage
    if r.end_time > cur then cur := r.end_time; end if;
    if cur >= pcfg.day_end then return true; end if;
  end loop;
  return cur >= pcfg.day_end;
end;
$$;

-- Preserve punch, leave, overtime and manual correction rules. Only cap full days.
create or replace function public.recompute_attendance_day(p_user uuid, p_date date)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  cfg public.attendance_config;
  r record;
  v_today date;
  v_open timestamptz := null;
  v_first_in timestamptz := null;
  v_last_out timestamptz := null;
  v_prev_out timestamptz := null;
  v_close timestamptz;
  v_worked int := 0;
  v_raw int := 0;
  v_gap int := 0;
  v_credited int := 0;
  v_count int := 0;
  v_status text;
  v_late boolean := false;
  v_late_min int := 0;
  v_missed boolean := false;
  v_ot int := 0;
  v_local_in time;
  v_leave_credit int := 0;
begin
  -- An admin-corrected day is authoritative until it is reset.
  if exists (select 1 from public.attendance_days
             where user_id = p_user and work_date = p_date and is_manual) then
    return;
  end if;

  select * into cfg from public.attendance_config where id;
  v_today := (now() at time zone cfg.timezone)::date;

  for r in
    select punch_type, punched_at
    from public.attendance_punches
    where user_id = p_user and work_date = p_date
    order by punched_at asc
  loop
    v_count := v_count + 1;
    if r.punch_type = 'in' then
      if v_first_in is null then v_first_in := r.punched_at; end if;
      if v_open is null then
        v_open := r.punched_at;
        if v_prev_out is not null then
          v_gap := v_gap + floor(extract(epoch from (r.punched_at - v_prev_out)) / 60.0);
        end if;
      end if;
    else
      if v_open is not null then
        v_worked := v_worked + public.attendance_segment_minutes(v_open, r.punched_at);
        v_raw := v_raw + ceil(extract(epoch from (r.punched_at - v_open)) / 60.0);
        v_open := null;
      end if;
      v_last_out := r.punched_at;
      v_prev_out := r.punched_at;
    end if;
  end loop;

  if v_open is not null then
    if p_date >= v_today then
      v_worked := v_worked + public.attendance_segment_minutes(v_open, now());
      v_raw := v_raw + ceil(extract(epoch from (now() - v_open)) / 60.0);
    else
      v_missed := true;
      v_close := (p_date + cfg.work_end) at time zone cfg.timezone;
      if v_close > v_open then
        v_worked := v_worked + public.attendance_segment_minutes(v_open, v_close);
        v_raw := v_raw + ceil(extract(epoch from (v_close - v_open)) / 60.0);
      end if;
    end if;
  end if;

  -- When lunch is excluded the thresholds are net working hours, so breaks are
  -- not credited back (otherwise punching out for lunch would re-add it).
  v_credited := v_worked
    + case when cfg.exclude_lunch then 0 else least(v_gap, cfg.break_minutes) end;

  -- credit approved partial-leave minutes for this user & date.
  -- Only partial leaves (quarter / half) contribute — a full-day leave day
  -- has no punches and so never reaches this function.
  select coalesce(sum(
    case lr.duration
      when 'quarter_day' then (cfg.full_day_hours * 60 * 0.25)::int
      when 'half_day'    then (cfg.full_day_hours * 60 * 0.5)::int
      else 0
    end
  ), 0)
  into v_leave_credit
  from public.leave_requests lr
  where lr.user_id = p_user
    and lr.status = 'approved'
    and lr.deleted_at is null
    and p_date between lr.start_date and lr.end_date
    and lr.duration in ('half_day', 'quarter_day');

  v_credited := v_credited + v_leave_credit;

  if v_first_in is not null then
    v_local_in := (v_first_in at time zone cfg.timezone)::time;
    v_late := v_local_in > (cfg.work_start + make_interval(mins => cfg.grace_minutes));
    if v_late then
      v_late_min := floor(extract(epoch from (v_local_in - cfg.work_start)) / 60.0);
    end if;
  end if;

  v_status := public.attendance_status_for(v_credited);

  if v_status = 'full_day' and cfg.minimum_planning_hours > 0
     and public.planned_minutes(p_user,p_date) < ceil(cfg.minimum_planning_hours * 60) then
    v_status := 'three_quarter_day';
  end if;

  if v_open is not null and not v_missed and v_status <> 'full_day' then
    v_status := 'present';
  end if;

  -- Overtime is measured on the actual time at work, not the counted window,
  -- so staying late still registers when counting is limited to office hours.
  v_ot := greatest(0, v_raw - (cfg.overtime_after_hours * 60)::int);

  insert into public.attendance_days (
    user_id, work_date, first_in_at, last_out_at, worked_minutes, credited_minutes, status,
    is_late, late_minutes, missed_punch_out, overtime_minutes, punch_count
  )
  values (p_user, p_date, v_first_in, v_last_out, v_worked, v_credited, v_status,
          v_late, v_late_min, v_missed, v_ot, v_count)
  on conflict (user_id, work_date) do update set
    first_in_at = excluded.first_in_at,
    last_out_at = excluded.last_out_at,
    worked_minutes = excluded.worked_minutes,
    credited_minutes = excluded.credited_minutes,
    status = excluded.status,
    is_late = excluded.is_late,
    late_minutes = excluded.late_minutes,
    missed_punch_out = excluded.missed_punch_out,
    overtime_minutes = excluded.overtime_minutes,
    punch_count = excluded.punch_count,
    updated_at = now();
end;
$$;


-- Only revisit days with punches. Planning alone cannot create attendance records.
create or replace function public.refresh_slot_attendance()
returns trigger language plpgsql security definer set search_path=public as $$
begin
  if not exists(select 1 from public.attendance_config where id and minimum_planning_hours>0)
    then return null; end if;
  if tg_op <> 'INSERT' and old.kind='day' and
     (tg_op='DELETE' or (old.user_id,old.plan_date,old.kind) is distinct from
                         (new.user_id,new.plan_date,new.kind)) then
    if exists(select 1 from public.attendance_punches where user_id=old.user_id and work_date=old.plan_date) then
      perform public.recompute_attendance_day(old.user_id,old.plan_date);
    end if;
  end if;
  if tg_op <> 'DELETE' and new.kind='day' then
    if exists(select 1 from public.attendance_punches where user_id=new.user_id and work_date=new.plan_date) then
      perform public.recompute_attendance_day(new.user_id,new.plan_date);
    end if;
  end if;
  return null;
end;
$$;
revoke all on function public.refresh_slot_attendance() from public;
drop trigger if exists refresh_slot_attendance on public.planning_slots;
create trigger refresh_slot_attendance after insert or delete or update of
  user_id,plan_date,kind,start_time,end_time on public.planning_slots
  for each row execute function public.refresh_slot_attendance();
