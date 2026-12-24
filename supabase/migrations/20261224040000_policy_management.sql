-- Policy Management (client, 17 Dec):
--   • Employee / Department / Sub-Department / Designation-wise applicability
--   • Effective date
--   • Deactivate (is_active already exists; now recorded with who and when)
--   • Notifications on a new or updated policy, with optional acknowledgement
--   • Employee-wise acknowledgement status with date and time (admin)
--   • Link a policy to an HRMS module
-- Every new column has a default that keeps today's behaviour: a policy applies
-- to everyone, needs acknowledgement, has no effective date and no module.
-- No existing row is changed.

alter table public.policies
  add column if not exists applies_all boolean not null default true,
  add column if not exists applies_user_ids uuid[] not null default '{}',
  add column if not exists applies_department_ids uuid[] not null default '{}',
  add column if not exists applies_team_ids uuid[] not null default '{}',
  add column if not exists applies_designation_ids uuid[] not null default '{}',
  add column if not exists effective_date date,
  add column if not exists requires_ack boolean not null default true,
  add column if not exists module text,
  add column if not exists deactivated_at timestamptz,
  add column if not exists deactivated_by uuid references public.profiles(id) on delete set null;

alter table public.policies drop constraint if exists policies_module_check;
alter table public.policies add constraint policies_module_check
  check (module is null or module ~ '^[a-z_]+$');

-- Does a policy apply to an employee?
create or replace function public.policy_applies_to(p public.policies, p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select p.applies_all
    or p_user = any(p.applies_user_ids)
    or exists (
      select 1 from public.profiles pr
      where pr.id = p_user
        and (pr.department_id = any(p.applies_department_ids)
          or pr.team_id = any(p.applies_team_ids)
          or pr.designation_id = any(p.applies_designation_ids))
    );
$$;
grant execute on function public.policy_applies_to(public.policies, uuid) to authenticated;

-- Record who deactivated a policy and when.
create or replace function public.policy_track_active()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.is_active is distinct from old.is_active then
    if new.is_active then
      new.deactivated_at := null;
      new.deactivated_by := null;
    else
      new.deactivated_at := now();
      new.deactivated_by := auth.uid();
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists trg_policy_track_active on public.policies;
create trigger trg_policy_track_active before update on public.policies
  for each row execute function public.policy_track_active();

-- Publish a new version and notify everyone the active policy applies to.
create or replace function public.publish_policy_version(p_policy uuid, p_content text, p_change_note text default null)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_next int;
  p public.policies;
  v_title text;
  v_body text;
  v_sent int := 0;
begin
  if not public.has_permission('policy.manage') then raise exception 'not allowed'; end if;
  select * into p from public.policies where id = p_policy;
  if not found then raise exception 'policy not found'; end if;
  v_next := p.current_version + 1;
  insert into public.policy_versions (policy_id, version, content, change_note, created_by)
  values (p_policy, v_next, p_content, p_change_note, auth.uid());
  update public.policies set current_version = v_next, updated_at = now() where id = p_policy;

  if p.is_active then
    v_title := case when v_next = 1 then 'New policy: ' else 'Policy updated: ' end || p.title;
    v_body := concat_ws(' · ',
      nullif(trim(coalesce(p_change_note, '')), ''),
      case when p.effective_date is not null
        then 'Effective from ' || to_char(p.effective_date, 'DD-MM-YYYY') end,
      case when p.requires_ack then 'Please read and acknowledge.' else 'Please read.' end);
    insert into public.notifications (user_id, kind, title, body, link, payload)
    select pr.id, 'policy_published', v_title, v_body, '/policies?policy=' || p.id,
           jsonb_build_object('policy_id', p.id, 'version', v_next)
    from public.profiles pr
    where coalesce(pr.status, 'active') = 'active'
      and pr.id is distinct from auth.uid()
      and public.policy_applies_to(p, pr.id);
    get diagnostics v_sent = row_count;
  end if;

  return jsonb_build_object('ok', true, 'version', v_next, 'notified', v_sent);
end;
$$;
grant execute on function public.publish_policy_version(uuid, text, text) to authenticated;
