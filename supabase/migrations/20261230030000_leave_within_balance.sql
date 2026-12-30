-- Paid leave cannot be applied for beyond the balance (client, 30 Dec).
--
-- An employee's own new leave request, or their own edit of a pending one, of
-- a paid type (Paid, Casual, Sick, …) must fit in what is left of that type
-- for the year the leave starts in:
--   left = allocated - used - days already waiting for approval
-- (used grows when a request is approved, see decide_leave). Unpaid types are
-- never limited. A leave approver changing someone else's request, and work
-- done without a signed-in user, are not limited either.
--
-- The form offers only types with days left; this is the same rule on the
-- server, so a request made another way is refused too. Existing requests are
-- not touched: the check runs only when a request is saved or its type, dates
-- or duration change.
--
-- Runs after trg_leave_days (triggers fire in name order), so new.days is
-- already counted.

create or replace function public.check_leave_within_balance()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_type public.leave_types;
  v_year int;
  v_allocated numeric;
  v_used numeric;
  v_waiting numeric;
  v_left numeric;
begin
  if auth.uid() is null or new.user_id is distinct from auth.uid() then
    return new;
  end if;
  if new.status <> 'pending' or new.deleted_at is not null then
    return new;
  end if;
  if tg_op = 'UPDATE'
     and new.leave_type_id is not distinct from old.leave_type_id
     and new.start_date is not distinct from old.start_date
     and new.end_date is not distinct from old.end_date
     and new.duration is not distinct from old.duration then
    return new;
  end if;

  select * into v_type from public.leave_types where id = new.leave_type_id;
  if not found or not v_type.is_paid then
    return new;
  end if;

  -- One application per person at a time, so two sent together cannot both
  -- spend the same days.
  perform pg_advisory_xact_lock(hashtextextended('leave-balance:' || new.user_id::text, 0));

  v_year := extract(year from new.start_date)::int;
  select allocated, used into v_allocated, v_used
    from public.leave_balances
   where user_id = new.user_id and leave_type_id = new.leave_type_id and year = v_year;
  select coalesce(sum(days), 0) into v_waiting
    from public.leave_requests
   where user_id = new.user_id
     and leave_type_id = new.leave_type_id
     and status = 'pending'
     and deleted_at is null
     and extract(year from start_date)::int = v_year
     and id <> new.id;
  v_left := greatest(0, coalesce(v_allocated, 0) - coalesce(v_used, 0) - v_waiting);

  if new.days > v_left then
    raise exception using
      errcode = '23514',
      message = format(
        'Not enough %s leave left for %s: %s day(s) available%s, this request is %s day(s). Apply for fewer days, or use unpaid leave for the rest.',
        v_type.name, v_year, trim_scale(v_left),
        case when v_waiting > 0
             then format(' (%s more waiting for approval)', trim_scale(v_waiting))
             else '' end,
        trim_scale(new.days));
  end if;
  return new;
end;
$$;

revoke all on function public.check_leave_within_balance() from public, anon, authenticated;

drop trigger if exists trg_leave_days_within_balance on public.leave_requests;
create trigger trg_leave_days_within_balance
  before insert or update of leave_type_id, start_date, end_date, duration
  on public.leave_requests
  for each row execute function public.check_leave_within_balance();

comment on function public.check_leave_within_balance() is
  'An employee''s own pending paid leave must fit in allocated - used - waiting for that type and year.';
