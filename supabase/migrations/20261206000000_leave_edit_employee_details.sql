-- 6 Dec: edit leave requests; fuller employee profile (Add Employee form).
--
-- 1. edit_leave_request: the employee edits their own PENDING request;
--    a leave approver edits any pending or approved request. For an approved
--    request the leave balances move with it (old type/year back, new
--    type/year charged) and partial-leave attendance is recounted. Every edit
--    is written to audit_log. Deciding and deleting are unchanged.
-- 2. Work details on profiles: employee type, work location, date of joining,
--    work experience. Visible like the rest of the profile.
-- 3. employee_personal_details: gender, date of birth, marital status,
--    personal email, addresses, emergency contact. Private: the employee and
--    users.manage only.
-- Additive; no existing row changes.

-- 1 ── edit leave ──────────────────────────────────────────────────────────────
create or replace function public.edit_leave_request(
  p_request uuid,
  p_leave_type uuid,
  p_start date,
  p_end date,
  p_duration text,
  p_reason text,
  p_remarks text default null
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  r public.leave_requests;
  n public.leave_requests;
  v_approver boolean := public.has_permission('leave.approve');
  d date;
begin
  if v_user is null then raise exception 'not authenticated'; end if;
  select * into r from public.leave_requests where id = p_request and deleted_at is null for update;
  if not found then raise exception 'leave request not found'; end if;
  if p_start is null or p_end is null or p_end < p_start then raise exception 'the end date must be on or after the start date'; end if;
  if p_end - p_start > 366 then raise exception 'a leave request cannot be longer than a year'; end if;
  if coalesce(p_duration, '') not in ('full_day', 'half_day', 'quarter_day') then raise exception 'invalid duration'; end if;
  if not exists (select 1 from public.leave_types where id = p_leave_type) then raise exception 'unknown leave type'; end if;

  if not ((r.user_id = v_user and r.status = 'pending')
          or (v_approver and r.status in ('pending', 'approved'))) then
    raise exception 'only a pending request can be edited (approved ones by a leave approver)';
  end if;
  if r.status = 'approved' and length(trim(coalesce(p_remarks, ''))) = 0 then
    raise exception 'a remark is required to change an approved leave';
  end if;

  update public.leave_requests set
    leave_type_id = p_leave_type, start_date = p_start, end_date = p_end,
    duration = p_duration, reason = nullif(trim(coalesce(p_reason, '')), ''),
    admin_remarks = case when length(trim(coalesce(p_remarks, ''))) > 0
                         then trim(p_remarks) else admin_remarks end
  where id = p_request
  returning * into n;

  if r.status = 'approved' then
    update public.leave_balances set used = greatest(0, used - r.days), updated_at = now()
     where user_id = r.user_id and leave_type_id = r.leave_type_id
       and year = extract(year from r.start_date)::int;
    insert into public.leave_balances (user_id, leave_type_id, year, allocated, used)
    values (n.user_id, n.leave_type_id, extract(year from n.start_date)::int, 0, n.days)
    on conflict (user_id, leave_type_id, year)
      do update set used = public.leave_balances.used + n.days, updated_at = now();
    -- Partial leave is credited in attendance: recount days that have a record.
    for d in
      select a.work_date from public.attendance_days a
       where a.user_id = r.user_id
         and (a.work_date between r.start_date and r.end_date
              or a.work_date between n.start_date and n.end_date)
    loop
      perform public.recompute_attendance_day(r.user_id, d);
    end loop;
  end if;

  insert into public.audit_log (actor_id, action, entity_type, entity_id, before_data, after_data)
  values (v_user, 'leave.edit', 'leave_requests', p_request, to_jsonb(r), to_jsonb(n));
  return jsonb_build_object('ok', true, 'days', n.days);
end;
$$;
revoke all on function public.edit_leave_request(uuid, uuid, date, date, text, text, text) from public, anon;
grant execute on function public.edit_leave_request(uuid, uuid, date, date, text, text, text) to authenticated;

-- 2 ── work details ─────────────────────────────────────────────────────────────
alter table public.profiles
  add column if not exists employee_type text
    check (employee_type is null or employee_type in ('full_time', 'part_time', 'intern', 'contract', 'probation', 'consultant')),
  add column if not exists work_location text check (length(work_location) <= 120),
  add column if not exists date_of_joining date,
  add column if not exists work_experience text
    check (work_experience is null or work_experience in ('fresher', 'experienced'));

-- 3 ── personal details (private) ───────────────────────────────────────────────
create table if not exists public.employee_personal_details (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  gender text check (gender is null or gender in ('male', 'female', 'other')),
  date_of_birth date,
  marital_status text check (marital_status is null or marital_status in ('single', 'married', 'divorced', 'widowed')),
  personal_email text check (personal_email is null or personal_email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  present_address text check (length(present_address) <= 500),
  permanent_address text check (length(permanent_address) <= 500),
  emergency_contact_name text check (length(emergency_contact_name) <= 120),
  emergency_contact_phone text check (length(emergency_contact_phone) <= 30),
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles(id) on delete set null default auth.uid()
);
alter table public.employee_personal_details enable row level security;
revoke all on public.employee_personal_details from anon;
drop policy if exists employee_personal_select on public.employee_personal_details;
create policy employee_personal_select on public.employee_personal_details for select to authenticated
  using (user_id = auth.uid() or public.has_permission('users.manage'));
drop policy if exists employee_personal_write on public.employee_personal_details;
create policy employee_personal_write on public.employee_personal_details for all to authenticated
  using (public.has_permission('users.manage')) with check (public.has_permission('users.manage'));
grant select, insert, update, delete on public.employee_personal_details to authenticated;
drop trigger if exists trg_employee_personal_updated on public.employee_personal_details;
create trigger trg_employee_personal_updated before update on public.employee_personal_details
  for each row execute function public.set_updated_at();
