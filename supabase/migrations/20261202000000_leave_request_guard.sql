-- Leave requests: close self-approval (2 Dec).
--
-- The access rules let an employee update any column of their own request,
-- or create one that was already approved, with a direct API call. Approval
-- drives paid leave and salary, so direct writes are now limited to what the
-- app does:
--   create   a pending request, nothing decided
--   owner    cancel their own pending request
--   approver (leave.approve) change the admin remark
-- Approving, rejecting and deleting go through decide_leave and
-- delete_leave_request, which check rights and keep balances right. Those run
-- as their owner, so this guard does not apply to them. No data is changed.

create or replace function public.guard_leave_request_write()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  if current_user not in ('authenticated', 'anon') then
    return new;
  end if;

  if tg_op = 'INSERT' then
    if new.status <> 'pending' or new.decided_by is not null or new.decided_at is not null
       or new.decision_remarks is not null or new.admin_remarks is not null
       or new.deleted_at is not null or new.deleted_by is not null
       or new.deletion_reason is not null then
      raise exception 'a new leave request must be pending' using errcode = '42501';
    end if;
    return new;
  end if;

  -- Cancel an own pending request.
  if old.user_id = auth.uid() and old.status = 'pending' and old.deleted_at is null
     and new.status = 'cancelled'
     and (to_jsonb(new) - 'status' - 'updated_at') = (to_jsonb(old) - 'status' - 'updated_at') then
    return new;
  end if;

  -- Admin remark.
  if public.has_permission('leave.approve')
     and (to_jsonb(new) - 'admin_remarks' - 'updated_at') = (to_jsonb(old) - 'admin_remarks' - 'updated_at') then
    return new;
  end if;

  raise exception 'not allowed to change this leave request' using errcode = '42501';
end;
$$;

drop trigger if exists trg_guard_leave_request on public.leave_requests;
create trigger trg_guard_leave_request before insert or update on public.leave_requests
  for each row execute function public.guard_leave_request_write();
