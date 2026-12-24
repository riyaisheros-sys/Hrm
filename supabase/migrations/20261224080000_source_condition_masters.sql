-- New scope (client, 17 Dec):
--  * "Recruitment – Source Master Create aur Edit option."
--  * "Assets – Condition Master Create aur Edit option."
-- Two coded masters managed in Centralized Masters. candidates.source and
-- assets.condition stay text columns holding the master code; no existing
-- row is changed (old free-text sources still display as they are).

create table if not exists public.recruitment_sources (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[a-z0-9_]+$'),
  name text not null,
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.asset_conditions (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[a-z0-9_]+$'),
  name text not null,
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.recruitment_sources enable row level security;
alter table public.asset_conditions enable row level security;

drop policy if exists recruitment_sources_select on public.recruitment_sources;
create policy recruitment_sources_select on public.recruitment_sources for select to authenticated using (true);
drop policy if exists recruitment_sources_write on public.recruitment_sources;
create policy recruitment_sources_write on public.recruitment_sources for all to authenticated
  using (public.has_permission('users.manage') or public.has_permission('recruitment.manage'))
  with check (public.has_permission('users.manage') or public.has_permission('recruitment.manage'));

drop policy if exists asset_conditions_select on public.asset_conditions;
create policy asset_conditions_select on public.asset_conditions for select to authenticated using (true);
drop policy if exists asset_conditions_write on public.asset_conditions;
create policy asset_conditions_write on public.asset_conditions for all to authenticated
  using (public.has_permission('users.manage') or public.has_permission('assets.manage'))
  with check (public.has_permission('users.manage') or public.has_permission('assets.manage'));

drop trigger if exists trg_recruitment_sources_updated on public.recruitment_sources;
create trigger trg_recruitment_sources_updated before update on public.recruitment_sources
  for each row execute function public.set_updated_at();
drop trigger if exists trg_recruitment_sources_audit on public.recruitment_sources;
create trigger trg_recruitment_sources_audit after insert or update or delete on public.recruitment_sources
  for each row execute function public.audit_master_change();

drop trigger if exists trg_asset_conditions_updated on public.asset_conditions;
create trigger trg_asset_conditions_updated before update on public.asset_conditions
  for each row execute function public.set_updated_at();
drop trigger if exists trg_asset_conditions_audit on public.asset_conditions;
create trigger trg_asset_conditions_audit after insert or update or delete on public.asset_conditions
  for each row execute function public.audit_master_change();

grant select, insert, update, delete on public.recruitment_sources to authenticated;
grant select, insert, update, delete on public.asset_conditions to authenticated;

-- The lists the screens offered until now.
insert into public.recruitment_sources (code, name, sort_order) values
  ('job_portal', 'Job portal', 1),
  ('linkedin', 'LinkedIn', 2),
  ('referral', 'Referral', 3),
  ('company_website', 'Company website', 4),
  ('walk_in', 'Walk-in', 5),
  ('consultancy', 'Consultancy', 6),
  ('campus', 'Campus', 7),
  ('other', 'Other', 8)
on conflict (code) do nothing;

insert into public.asset_conditions (code, name, sort_order) values
  ('good', 'Good', 1),
  ('fair', 'Fair', 2),
  ('poor', 'Poor', 3),
  ('damaged', 'Damaged', 4),
  ('under_repair', 'Under repair', 5),
  ('lost', 'Lost', 6)
on conflict (code) do nothing;
