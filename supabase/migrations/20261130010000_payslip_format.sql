-- Standard salary slip with edit options (client, 30 Nov).
--   payslip_templates.settings  company block, which fields and sections show
--   employee_pay_details        joining date, PAN, UAN, PF / ESI no., bank
-- Pay details are private: the employee sees their own, salary.view holders
-- see all, and only the salary edit right can change them. Additive only.

alter table public.payslip_templates
  add column if not exists settings jsonb not null default '{}'::jsonb;

create table if not exists public.employee_pay_details (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  date_of_joining date,
  pan text check (pan is null or pan ~ '^[A-Z]{5}[0-9]{4}[A-Z]$'),
  uan text check (uan is null or uan ~ '^[0-9]{12}$'),
  pf_no text check (length(pf_no) <= 40),
  esi_no text check (length(esi_no) <= 40),
  bank_name text check (length(bank_name) <= 80),
  bank_account text check (bank_account is null or bank_account ~ '^[0-9A-Za-z]{4,34}$'),
  ifsc text check (ifsc is null or ifsc ~ '^[A-Z]{4}0[A-Z0-9]{6}$'),
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles(id) on delete set null default auth.uid()
);

alter table public.employee_pay_details enable row level security;
revoke all on public.employee_pay_details from anon;

drop policy if exists employee_pay_details_select on public.employee_pay_details;
create policy employee_pay_details_select on public.employee_pay_details for select to authenticated
  using ((user_id = auth.uid() and public.has_permission('salary.view_own'))
         or public.has_permission('salary.view') or public.has_module_action('salary', 'edit'));
drop policy if exists employee_pay_details_insert on public.employee_pay_details;
create policy employee_pay_details_insert on public.employee_pay_details for insert to authenticated
  with check (public.has_module_action('salary', 'edit'));
drop policy if exists employee_pay_details_update on public.employee_pay_details;
create policy employee_pay_details_update on public.employee_pay_details for update to authenticated
  using (public.has_module_action('salary', 'edit')) with check (public.has_module_action('salary', 'edit'));
drop policy if exists employee_pay_details_delete on public.employee_pay_details;
create policy employee_pay_details_delete on public.employee_pay_details for delete to authenticated
  using (public.has_module_action('salary', 'edit'));
grant select, insert, update, delete on public.employee_pay_details to authenticated;

drop trigger if exists trg_employee_pay_details_updated on public.employee_pay_details;
create trigger trg_employee_pay_details_updated before update on public.employee_pay_details
  for each row execute function public.set_updated_at();
