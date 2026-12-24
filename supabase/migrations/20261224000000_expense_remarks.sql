-- Office expenses: separate remarks for the person who entered the expense
-- (existing `remarks`), the approver (approve / reject) and the payer, plus
-- who marked it paid and when. Approval details stay in decided_by / decided_at.
-- Adds columns only; existing rows keep every value.

alter table public.office_expenses
  add column if not exists approver_remarks text,
  add column if not exists payment_remarks text,
  add column if not exists paid_by uuid references public.profiles(id) on delete set null,
  add column if not exists paid_at timestamptz;

create or replace function public.office_expense_status_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  new.updated_at := now();
  if new.status is distinct from old.status then
    if not public.has_permission('expenses.manage') then
      raise exception 'only an expense manager can change the status';
    end if;
    if new.status = 'paid' then
      new.paid_by := auth.uid();
      new.paid_at := now();
    else
      new.decided_by := auth.uid();
      new.decided_at := now();
    end if;
  end if;
  -- Approver and payment remarks are written only by expense managers.
  if (new.approver_remarks is distinct from old.approver_remarks
      or new.payment_remarks is distinct from old.payment_remarks)
     and not public.has_permission('expenses.manage') then
    raise exception 'only an expense manager can add approver or payment remarks';
  end if;
  return new;
end;
$$;
