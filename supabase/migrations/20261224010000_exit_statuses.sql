-- Exit Status master (client, 17 Dec): exit statuses are created and edited in
-- Centralized Masters instead of being fixed in the code. The three existing
-- statuses are seeded with their current codes, so every existing exit keeps
-- its status. resignations.status now points at the master (FK on the code)
-- instead of a fixed check list. Adds a table and swaps one constraint; no
-- existing row is changed.

create table if not exists public.exit_statuses (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[a-z0-9_]+$'),
  name text not null,
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.exit_statuses enable row level security;

drop policy if exists exit_statuses_select on public.exit_statuses;
create policy exit_statuses_select on public.exit_statuses for select to authenticated using (true);
drop policy if exists exit_statuses_write on public.exit_statuses;
create policy exit_statuses_write on public.exit_statuses for all to authenticated
  using (public.has_permission('users.manage') or public.has_permission('lifecycle.manage'))
  with check (public.has_permission('users.manage') or public.has_permission('lifecycle.manage'));

drop trigger if exists trg_exit_statuses_updated on public.exit_statuses;
create trigger trg_exit_statuses_updated before update on public.exit_statuses
  for each row execute function public.set_updated_at();
drop trigger if exists trg_exit_statuses_audit on public.exit_statuses;
create trigger trg_exit_statuses_audit after insert or update or delete on public.exit_statuses
  for each row execute function public.audit_master_change();
grant select, insert, update, delete on public.exit_statuses to authenticated;

insert into public.exit_statuses (code, name, sort_order) values
  ('pending', 'Pending', 1),
  ('in_clearance', 'In clearance', 2),
  ('completed', 'Completed', 3)
on conflict (code) do nothing;

-- Any status already in use stays valid (none expected beyond the three).
insert into public.exit_statuses (code, name, sort_order)
select distinct r.status, initcap(replace(r.status, '_', ' ')), 10
from public.resignations r
where not exists (select 1 from public.exit_statuses s where s.code = r.status)
  and r.status ~ '^[a-z0-9_]+$';

alter table public.resignations drop constraint if exists resignations_status_check;
alter table public.resignations drop constraint if exists resignations_status_fkey;
alter table public.resignations
  add constraint resignations_status_fkey foreign key (status)
  references public.exit_statuses(code) on update cascade on delete restrict;
