-- Task master (client ask, 30 Dec):
--   Task Type - New / Routine ka master in Centralised Masters
--   Respective Groups will come under these task types
--   Respective tasks will come under these respective groups
--   Respective Task displays to Respective users
--
-- 1. Each task group gets a task type. NULL = not assigned yet, shown under
--    both types so nothing disappears until the client sorts the groups.
-- 2. task_templates: the tasks defined under a group in Centralized Masters.
-- 3. task_template_users: who a template is for. No rows = everyone.
-- Existing tasks are not touched.

alter table public.task_categories
  add column if not exists nature text
    check (nature is null or nature in ('new', 'routine'));

comment on column public.task_categories.nature is
  'Task type this group belongs to (new / routine). NULL = shown under both.';

create table if not exists public.task_templates (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.task_categories(id) on delete cascade,
  title text not null check (length(btrim(title)) > 0),
  description text,
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists task_templates_group_title
  on public.task_templates (category_id, lower(btrim(title)));

create table if not exists public.task_template_users (
  template_id uuid not null references public.task_templates(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  primary key (template_id, user_id)
);

create index if not exists task_template_users_user on public.task_template_users (user_id);

-- A template is for me when it names me, or names nobody (= everyone).
create or replace function public.task_template_for_me(tid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select not exists (select 1 from public.task_template_users u where u.template_id = tid)
      or exists (
        select 1 from public.task_template_users u
        where u.template_id = tid and u.user_id = auth.uid()
      );
$$;

revoke all on function public.task_template_for_me(uuid) from public, anon;
grant execute on function public.task_template_for_me(uuid) to authenticated;

alter table public.task_templates enable row level security;
alter table public.task_template_users enable row level security;

-- Managers (assign / manage) see every template; others only their own.
drop policy if exists task_templates_select on public.task_templates;
create policy task_templates_select on public.task_templates
  for select to authenticated
  using (
    public.has_permission('tasks.manage')
    or public.has_permission('tasks.assign')
    or public.task_template_for_me(id)
  );

drop policy if exists task_templates_write on public.task_templates;
create policy task_templates_write on public.task_templates
  for all to authenticated
  using (public.has_permission('tasks.manage'))
  with check (public.has_permission('tasks.manage'));

drop policy if exists task_template_users_select on public.task_template_users;
create policy task_template_users_select on public.task_template_users
  for select to authenticated
  using (
    user_id = auth.uid()
    or public.has_permission('tasks.manage')
    or public.has_permission('tasks.assign')
  );

drop policy if exists task_template_users_write on public.task_template_users;
create policy task_template_users_write on public.task_template_users
  for all to authenticated
  using (public.has_permission('tasks.manage'))
  with check (public.has_permission('tasks.manage'));

-- Replace who a template is for in one step, so a half-done save can never
-- leave it open to everyone. Runs with the caller's rights (RLS applies).
create or replace function public.set_task_template_users(tid uuid, uids uuid[])
returns void
language plpgsql
security invoker
set search_path = public
as $$
begin
  delete from public.task_template_users
   where template_id = tid and not (user_id = any (coalesce(uids, '{}')));
  insert into public.task_template_users (template_id, user_id)
  select tid, u from unnest(coalesce(uids, '{}')) as u
  on conflict do nothing;
end;
$$;

revoke all on function public.set_task_template_users(uuid, uuid[]) from public, anon;
grant execute on function public.set_task_template_users(uuid, uuid[]) to authenticated;

drop trigger if exists trg_task_templates_updated on public.task_templates;
create trigger trg_task_templates_updated before update on public.task_templates
  for each row execute function public.set_updated_at();

-- Same audit trail as the other masters.
drop trigger if exists trg_task_templates_audit on public.task_templates;
create trigger trg_task_templates_audit after insert or update or delete on public.task_templates
  for each row execute function public.audit_master_change();

revoke all on public.task_templates, public.task_template_users from anon;
grant select, insert, update, delete on public.task_templates, public.task_template_users
  to authenticated;
