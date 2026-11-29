-- Salary and attendance corrections (client, 30 Nov).
--
-- 1. Quarter leave. The engine knew full (8.5 h), half (4.25 h) and quarter
--    worked (2.13 h) only, so leaving a quarter early counted as a HALF day.
--    New status three_quarter_day = a quarter off, three quarters paid. It
--    starts at three_quarter_day_hours (6.38 h), with the same grace as the
--    other thresholds. Past days keep their status until recomputed.
-- 2. Salary: choose the day basis (actual month days / always 30); a saved
--    payslip can be edited with a reason, and every change keeps history.
-- 3. Appraisal type can be any master type (the fixed list rejected them).
--    Deleting review periods / appraisals is now audited.
-- No existing row is changed by this migration.

-- 1 -- quarter leave ---------------------------------------------------------
alter table public.attendance_config
  add column if not exists three_quarter_day_hours numeric not null default 6.38
  check (three_quarter_day_hours > 0);

alter table public.attendance_days drop constraint if exists attendance_days_status_check;
alter table public.attendance_days add constraint attendance_days_status_check check (
  status in ('present', 'full_day', 'three_quarter_day', 'half_day', 'quarter_day', 'absent'));

create or replace function public.attendance_status_for(p_minutes integer)
returns text
language sql stable security definer set search_path to 'public'
as $$
  select case
    when p_minutes + c.grace_minutes >= c.full_day_hours * 60 then 'full_day'
    when p_minutes + c.grace_minutes >= c.three_quarter_day_hours * 60 then 'three_quarter_day'
    when p_minutes + c.grace_minutes >= c.half_day_hours * 60 then 'half_day'
    when p_minutes + c.grace_minutes >= c.quarter_day_hours * 60 then 'quarter_day'
    else 'absent'
  end
  from public.attendance_config c where c.id;
$$;

CREATE OR REPLACE FUNCTION public.admin_set_attendance(p_user uuid, p_date date, p_in time without time zone, p_out time without time zone, p_status text, p_remarks text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  cfg public.attendance_config;
  v_admin uuid := auth.uid();
  v_today date;
  v_old public.attendance_days;
  v_had_row boolean;
  v_worked int := 0;
  v_status text;
  v_late boolean := false;
  v_late_min int := 0;
  v_first_in timestamptz := null;
  v_last_out timestamptz := null;
  v_new public.attendance_days;
begin
  if not public.has_permission('attendance.manage') then
    raise exception 'not allowed to edit attendance';
  end if;
  if p_remarks is null or length(trim(p_remarks)) = 0 then
    raise exception 'a remark is required';
  end if;
  if p_status is not null
     and p_status not in ('full_day', 'three_quarter_day', 'half_day', 'quarter_day', 'absent') then
    raise exception 'invalid status';
  end if;

  select * into cfg from public.attendance_config where id;
  v_today := (now() at time zone cfg.timezone)::date;
  if p_date > v_today then raise exception 'cannot enter attendance for a future date'; end if;

  if p_in is not null and p_out is not null then
    if p_out <= p_in then raise exception 'punch-out must be after punch-in'; end if;
    v_worked := ceil(extract(epoch from (p_out - p_in)) / 60.0);
  elsif p_status is null then
    raise exception 'enter both punch-in and punch-out times, or choose a status';
  end if;

  if p_in is not null then
    v_first_in := (p_date + p_in) at time zone cfg.timezone;
    v_late := p_in > (cfg.work_start + make_interval(mins => cfg.grace_minutes));
    if v_late then
      v_late_min := floor(extract(epoch from (p_in - cfg.work_start)) / 60.0);
    end if;
  end if;
  if p_out is not null then
    v_last_out := (p_date + p_out) at time zone cfg.timezone;
  end if;

  v_status := coalesce(p_status, public.attendance_status_for(v_worked));

  select * into v_old from public.attendance_days where user_id = p_user and work_date = p_date;
  v_had_row := found;

  insert into public.attendance_days (
    user_id, work_date, first_in_at, last_out_at, worked_minutes, credited_minutes, status,
    is_late, late_minutes, missed_punch_out, overtime_minutes,
    is_manual, remarks, corrected_by, corrected_at
  )
  values (p_user, p_date, v_first_in, v_last_out, v_worked, v_worked, v_status,
          v_late, v_late_min, false,
          greatest(0, v_worked - (cfg.overtime_after_hours * 60)::int),
          true, trim(p_remarks), v_admin, now())
  on conflict (user_id, work_date) do update set
    first_in_at = excluded.first_in_at,
    last_out_at = excluded.last_out_at,
    worked_minutes = excluded.worked_minutes,
    credited_minutes = excluded.credited_minutes,
    status = excluded.status,
    is_late = excluded.is_late,
    late_minutes = excluded.late_minutes,
    missed_punch_out = false,
    overtime_minutes = excluded.overtime_minutes,
    is_manual = true,
    remarks = excluded.remarks,
    corrected_by = excluded.corrected_by,
    corrected_at = excluded.corrected_at,
    updated_at = now()
  returning * into v_new;

  insert into public.attendance_corrections
    (user_id, work_date, action, old_value, new_value, remarks, corrected_by)
  values (p_user, p_date, 'set',
          case when v_had_row then to_jsonb(v_old) end, to_jsonb(v_new), trim(p_remarks), v_admin);

  -- The punch-in lock follows the last day with an attendance row. A day the
  -- admin created from scratch must not start locking the employee out.
  if not v_had_row then
    insert into public.planning_compliance
      (user_id, work_date, unlocked, unlocked_by, unlocked_at, unlock_remarks)
    values (p_user, p_date, true, v_admin, now(), 'Manual attendance entry')
    on conflict (user_id, work_date) do nothing;
  end if;

  return jsonb_build_object('ok', true, 'status', v_status, 'worked_minutes', v_worked);
end;
$function$;

CREATE OR REPLACE FUNCTION public.compute_appraisal_scores(p_appraisal uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  a public.appraisals;
  c public.appraisal_cycles;
  v_daycount int;
  v_weight numeric;
  v_workdays int;
  v_compliant int;
  v_total_tasks int;
  v_done_tasks int;
  v_att numeric;
  v_task numeric;
  v_plan numeric;
  v_overall numeric;
  v_incr numeric;
  v_promo boolean;
begin
  if not public.has_permission('appraisal.manage') then raise exception 'not allowed'; end if;
  select * into a from public.appraisals where id = p_appraisal;
  if not found then raise exception 'appraisal not found'; end if;
  select * into c from public.appraisal_cycles where id = a.cycle_id;

  -- Attendance: weighted day score (full=1, quarter leave=0.75, half=0.5, quarter=0.25, absent=0).
  select count(*),
         coalesce(sum(case status
           when 'full_day' then 1 when 'present' then 1
           when 'three_quarter_day' then 0.75 when 'half_day' then 0.5 when 'quarter_day' then 0.25 else 0 end), 0)
    into v_daycount, v_weight
    from public.attendance_days
    where user_id = a.user_id and work_date between c.period_start and c.period_end;
  v_att := case when v_daycount > 0 then round(v_weight / v_daycount * 100, 1) else 0 end;

  -- Planning: fully-planned (or unlocked) working days / working days.
  select count(*) into v_workdays from public.attendance_days
    where user_id = a.user_id and work_date between c.period_start and c.period_end
      and status in ('full_day', 'present', 'three_quarter_day', 'half_day', 'quarter_day');
  select count(*) into v_compliant
    from public.planning_compliant_days(a.user_id, c.period_start, c.period_end + 1);
  v_plan := case when v_workdays > 0 then round(v_compliant::numeric / v_workdays * 100, 1) else 0 end;

  -- Tasks: completed (terminal) / total, for tasks created in the period.
  select count(*) into v_total_tasks from public.tasks t
    where (t.assignee_id = a.user_id or t.created_by = a.user_id)
      and t.created_at::date between c.period_start and c.period_end;
  select count(*) into v_done_tasks from public.tasks t
    join public.task_statuses s on s.id = t.status_id
    where (t.assignee_id = a.user_id or t.created_by = a.user_id)
      and t.created_at::date between c.period_start and c.period_end
      and s.is_terminal;
  v_task := case when v_total_tasks > 0 then round(v_done_tasks::numeric / v_total_tasks * 100, 1) else 0 end;

  v_overall := round((v_att + v_task + v_plan) / 3, 1);
  v_incr := case when v_overall >= 90 then 15 when v_overall >= 75 then 10 when v_overall >= 60 then 5 else 0 end;
  v_promo := v_overall >= 85 and coalesce(a.performance_rating, 0) >= 4;

  update public.appraisals set
    attendance_score = v_att, task_score = v_task, planning_score = v_plan,
    overall_score = v_overall, increment_recommendation = v_incr,
    promotion_recommended = v_promo, updated_at = now()
  where id = p_appraisal;

  return jsonb_build_object(
    'attendance_score', v_att, 'task_score', v_task, 'planning_score', v_plan,
    'overall_score', v_overall, 'increment_recommendation', v_incr,
    'promotion_recommended', v_promo
  );
end;
$function$;

CREATE OR REPLACE FUNCTION public.init_appraisal_items(p_appraisal uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  a public.appraisals;
  c public.appraisal_cycles;
  r record;
  v_days int; v_weight numeric;
  v_worked int; v_late int; v_compliant int;
  v_total int; v_done int; v_due int; v_ontime int;
  v_entries int; v_late_entries int; v_grace int;
  v_score numeric; v_note text; v_pct numeric;
  v_period text;
begin
  select * into a from public.appraisals where id = p_appraisal;
  if not found then raise exception 'appraisal not found'; end if;
  if coalesce(array_length(public.appraisal_scoring_roles(p_appraisal), 1), 0) = 0 then
    raise exception 'not allowed';
  end if;
  select * into c from public.appraisal_cycles where id = a.cycle_id;
  v_period := to_char(c.period_start, 'DD Mon YYYY') || ' – ' || to_char(c.period_end, 'DD Mon YYYY');

  if c.status = 'open' then
    insert into public.appraisal_item_scores
      (appraisal_id, item_id, kind, item_name, sort_order, system_metric)
    select p_appraisal, i.id, i.kind, i.name, i.sort_order, i.system_metric
      from public.user_performance_items u
      join public.performance_items i on i.id = u.item_id and i.is_active
     where u.user_id = a.user_id
    on conflict (appraisal_id, item_id) do nothing;

    -- Period facts, shared by every metric.
    select count(*),
           coalesce(sum(case status when 'full_day' then 1 when 'present' then 1
                                    when 'three_quarter_day' then 0.75
                                    when 'half_day' then 0.5 when 'quarter_day' then 0.25
                                    else 0 end), 0),
           count(*) filter (where status in ('full_day', 'present', 'three_quarter_day', 'half_day', 'quarter_day')),
           count(*) filter (where is_late)
      into v_days, v_weight, v_worked, v_late
      from public.attendance_days
     where user_id = a.user_id and work_date between c.period_start and c.period_end;
    select count(*) into v_compliant
      from public.planning_compliant_days(a.user_id, c.period_start, c.period_end + 1);
    -- Planning discipline: entries first made after their slot had ended.
    select count(*), count(*) filter (where public.late_minutes(ps) > 0)
      into v_entries, v_late_entries
      from public.planning_slots ps
     where ps.user_id = a.user_id and ps.kind = 'day'
       and ps.plan_date between c.period_start and c.period_end;
    select late_entry_grace_minutes into v_grace from public.planning_config where id;
    select count(*),
           count(*) filter (where s.is_terminal),
           count(*) filter (where s.is_terminal and t.due_date is not null and t.completed_at is not null),
           count(*) filter (where s.is_terminal and t.due_date is not null and t.completed_at is not null
                              and t.completed_at::date <= t.due_date)
      into v_total, v_done, v_due, v_ontime
      from public.tasks t join public.task_statuses s on s.id = t.status_id
     where t.assignee_id = a.user_id
       and t.created_at::date between c.period_start and c.period_end;

    for r in
      select id, system_metric from public.appraisal_item_scores
       where appraisal_id = p_appraisal and system_metric is not null
    loop
      v_score := null;
      case r.system_metric
        when 'attendance' then
          if v_days > 0 then
            v_pct := round(v_weight / v_days * 100, 1);
            v_score := round(v_pct / 10, 1);
            v_note := 'Attendance: ' || trim(to_char(v_weight, 'FM990.##')) || ' day-credits over '
              || v_days || ' recorded days = ' || v_pct || '% → ' || v_score
              || ' / 10. Full day = 1, quarter leave = 0.75, half = 0.5, quarter day = 0.25, absent = 0.';
          else
            v_note := 'No attendance recorded in this period — not scored.';
          end if;
        when 'punctuality' then
          if v_worked > 0 then
            v_pct := round((v_worked - v_late)::numeric / v_worked * 100, 1);
            v_score := round(v_pct / 10, 1);
            v_note := 'Punctuality: on time on ' || (v_worked - v_late) || ' of ' || v_worked
              || ' worked days (' || v_late || ' late) = ' || v_pct || '% → ' || v_score || ' / 10.';
          else
            v_note := 'No worked days in this period — not scored.';
          end if;
        when 'task_completion' then
          if v_total > 0 then
            v_pct := round(v_done::numeric / v_total * 100, 1);
            v_score := round(v_pct / 10, 1);
            v_note := 'Task completion: ' || v_done || ' of ' || v_total
              || ' tasks assigned in the period are completed = ' || v_pct || '% → ' || v_score || ' / 10.';
          else
            v_note := 'No tasks assigned in this period — not scored.';
          end if;
        when 'task_on_time' then
          if v_due > 0 then
            v_pct := round(v_ontime::numeric / v_due * 100, 1);
            v_score := round(v_pct / 10, 1);
            v_note := 'Tasks on time: ' || v_ontime || ' of ' || v_due
              || ' completed tasks with a due date were finished on or before it = '
              || v_pct || '% → ' || v_score || ' / 10.';
          else
            v_note := 'No completed tasks with a due date in this period — not scored.';
          end if;
        when 'planning' then
          if v_worked > 0 then
            v_pct := round(least(v_compliant, v_worked)::numeric / v_worked * 100, 1);
            v_score := round(v_pct / 10, 1);
            v_note := 'Planning: ' || least(v_compliant, v_worked) || ' of ' || v_worked
              || ' worked days were fully planned (or admin-unlocked) = ' || v_pct || '% → '
              || v_score || ' / 10.';
          else
            v_note := 'No worked days in this period — not scored.';
          end if;
          if v_entries > 0 then
            v_note := v_note || ' Discipline: ' || v_late_entries || ' of ' || v_entries
              || ' planning entries were made late (more than ' || v_grace
              || ' min after the slot ended).';
          end if;
        when 'planning_discipline' then
          if v_entries > 0 then
            v_pct := round((v_entries - v_late_entries)::numeric / v_entries * 100, 1);
            v_score := round(v_pct / 10, 1);
            v_note := 'Planning discipline: ' || (v_entries - v_late_entries) || ' of ' || v_entries
              || ' planning entries were made on time (' || v_late_entries
              || ' late — entered more than ' || v_grace || ' min after the slot ended) = '
              || v_pct || '% → ' || v_score || ' / 10.';
          else
            v_note := 'No planning entries in this period — not scored.';
          end if;
        else
          v_note := null;
      end case;
      update public.appraisal_item_scores
         set system_score = v_score,
             system_remarks = v_note || ' Period: ' || v_period || '.'
       where id = r.id;
    end loop;
  end if;

  return (select count(*)::int from public.appraisal_item_scores where appraisal_id = p_appraisal);
end;
$function$;

-- 2 -- salary ----------------------------------------------------------------
alter table public.salary_policy
  add column if not exists month_days_basis text not null default 'actual'
  check (month_days_basis in ('actual', 'fixed_30'));

alter table public.salary_runs
  add column if not exists three_quarter_days numeric not null default 0,
  add column if not exists is_manual boolean not null default false;

create table if not exists public.salary_run_history (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null,
  user_id uuid not null,
  period_month date not null,
  action text not null check (action in ('edit', 'compute')),
  reason text,
  before_data jsonb not null,
  after_data jsonb not null,
  changed_by uuid references public.profiles(id) on delete set null,
  changed_at timestamptz not null default now()
);
create index if not exists idx_salary_run_history_run on public.salary_run_history(run_id, changed_at desc);
alter table public.salary_run_history enable row level security;
drop policy if exists salary_run_history_select on public.salary_run_history;
create policy salary_run_history_select on public.salary_run_history for select to authenticated
  using ((user_id = auth.uid() and public.has_permission('salary.view_own'))
         or public.has_permission('salary.view') or public.has_permission('salary.manage'));
revoke insert, update, delete, truncate on public.salary_run_history from anon, authenticated;
grant select on public.salary_run_history to authenticated;

create or replace function public.log_salary_run_change()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_reason text := nullif(current_setting('app.salary_edit_reason', true), '');
begin
  if (to_jsonb(old) - 'computed_at' - 'computed_by') = (to_jsonb(new) - 'computed_at' - 'computed_by') then
    return new;
  end if;
  insert into public.salary_run_history
    (run_id, user_id, period_month, action, reason, before_data, after_data, changed_by)
  values (new.id, new.user_id, new.period_month,
          case when v_reason is null then 'compute' else 'edit' end, v_reason,
          to_jsonb(old), to_jsonb(new), coalesce(auth.uid(), new.computed_by));
  return new;
end;
$$;
revoke all on function public.log_salary_run_change() from public, anon, authenticated;
drop trigger if exists trg_salary_run_history on public.salary_runs;
create trigger trg_salary_run_history after update on public.salary_runs
  for each row execute function public.log_salary_run_change();

create or replace function public.edit_salary_run(p_run uuid, p_values jsonb, p_reason text)
returns public.salary_runs
language plpgsql security definer set search_path = public as $$
declare
  r public.salary_runs;
  k text;
  v numeric;
  b jsonb;
begin
  if not public.has_module_action('salary', 'edit') then
    raise exception 'not allowed to edit payslips';
  end if;
  if length(trim(coalesce(p_reason, ''))) = 0 then raise exception 'a reason is required'; end if;
  if p_values is null or jsonb_typeof(p_values) <> 'object' then raise exception 'nothing to change'; end if;
  select * into r from public.salary_runs where id = p_run for update;
  if not found then raise exception 'payslip not found'; end if;

  for k in select jsonb_object_keys(p_values) loop
    if k not in ('present_days','three_quarter_days','half_days','quarter_days','absent_days',
                 'paid_leave_days','sundays','holidays','paid_units','late_count','overtime_minutes',
                 'base_earned','overtime_pay','incentives','increments','penalties',
                 'pf','esic','professional_tax','tds') then
      raise exception 'field % cannot be edited', k;
    end if;
    if jsonb_typeof(p_values -> k) <> 'number' then raise exception '% must be a number', k; end if;
    v := (p_values ->> k)::numeric;
    if v < 0 or v > 100000000 then raise exception '% is out of range', k; end if;
  end loop;

  r.present_days := coalesce((p_values->>'present_days')::numeric, r.present_days);
  r.three_quarter_days := coalesce((p_values->>'three_quarter_days')::numeric, r.three_quarter_days);
  r.half_days := coalesce((p_values->>'half_days')::numeric, r.half_days);
  r.quarter_days := coalesce((p_values->>'quarter_days')::numeric, r.quarter_days);
  r.absent_days := coalesce((p_values->>'absent_days')::numeric, r.absent_days);
  r.paid_leave_days := coalesce((p_values->>'paid_leave_days')::numeric, r.paid_leave_days);
  r.late_count := coalesce((p_values->>'late_count')::numeric::int, r.late_count);
  r.overtime_minutes := coalesce((p_values->>'overtime_minutes')::numeric::int, r.overtime_minutes);
  r.base_earned := round(coalesce((p_values->>'base_earned')::numeric, r.base_earned));
  r.overtime_pay := round(coalesce((p_values->>'overtime_pay')::numeric, r.overtime_pay));
  r.incentives := round(coalesce((p_values->>'incentives')::numeric, r.incentives));
  r.increments := round(coalesce((p_values->>'increments')::numeric, r.increments));
  r.penalties := round(coalesce((p_values->>'penalties')::numeric, r.penalties));
  r.pf := round(coalesce((p_values->>'pf')::numeric, r.pf));
  r.esic := round(coalesce((p_values->>'esic')::numeric, r.esic));
  r.professional_tax := round(coalesce((p_values->>'professional_tax')::numeric, r.professional_tax));
  r.tds := round(coalesce((p_values->>'tds')::numeric, r.tds));
  -- Totals always follow the parts, so a payslip can never stop adding up.
  r.gross := r.base_earned + r.overtime_pay + r.incentives + r.increments;
  r.net := r.gross - r.penalties - r.pf - r.esic - r.professional_tax - r.tds;

  b := coalesce(r.breakdown, '{}'::jsonb);
  if p_values ? 'sundays' then b := b || jsonb_build_object('sundays', p_values->'sundays'); end if;
  if p_values ? 'holidays' then b := b || jsonb_build_object('holidays', p_values->'holidays'); end if;
  if p_values ? 'paid_units' then b := b || jsonb_build_object('paidUnits', p_values->'paid_units'); end if;
  b := b || jsonb_build_object('manualReason', trim(p_reason));

  perform set_config('app.salary_edit_reason', trim(p_reason), true);
  update public.salary_runs set
    present_days = r.present_days, three_quarter_days = r.three_quarter_days, half_days = r.half_days,
    quarter_days = r.quarter_days, absent_days = r.absent_days, paid_leave_days = r.paid_leave_days,
    late_count = r.late_count, overtime_minutes = r.overtime_minutes,
    base_earned = r.base_earned, overtime_pay = r.overtime_pay, incentives = r.incentives,
    increments = r.increments, penalties = r.penalties, pf = r.pf, esic = r.esic,
    professional_tax = r.professional_tax, tds = r.tds, gross = r.gross, net = r.net,
    breakdown = b, is_manual = true
  where id = p_run returning * into r;
  perform set_config('app.salary_edit_reason', '', true);
  return r;
end;
$$;
revoke all on function public.edit_salary_run(uuid, jsonb, text) from public, anon;
grant execute on function public.edit_salary_run(uuid, jsonb, text) to authenticated;

-- 3 -- appraisals --------------------------------------------------------------
alter table public.appraisal_cycles drop constraint if exists appraisal_cycles_cycle_type_check;
alter table public.appraisal_cycles add constraint appraisal_cycles_cycle_type_check
  check (cycle_type ~ '^[a-z0-9_]+$');

drop trigger if exists trg_audit_appraisal_cycles on public.appraisal_cycles;
create trigger trg_audit_appraisal_cycles after insert or update or delete on public.appraisal_cycles
  for each row execute function public.audit_trigger();
drop trigger if exists trg_audit_appraisals_delete on public.appraisals;
create trigger trg_audit_appraisals_delete after delete on public.appraisals
  for each row execute function public.audit_trigger();
