-- Client (28 Dec): "Manager selection — manager kon kon hai uske selection ka
-- option. Like Aarti manager role m nahi hai to option m bhi nahi show hona
-- chahiye, to uska bhi hamare according selection ho ki kis kis ko show
-- karwaye manager me."
--
-- Each role can be marked "show in manager lists". NULL means the default:
-- Manager, Team Leader, HR and Super Admin are shown, other roles are not.
-- No existing row is changed.

alter table public.roles add column if not exists in_manager_list boolean;

comment on column public.roles.in_manager_list is
  'Show people with this role in manager pickers. NULL = default (manager, team_leader, hr, super_admin).';

-- Active people who hold at least one role shown in manager lists. Security
-- definer so pickers used by non-admins (e.g. recruitment hiring manager) get
-- the same list; it returns ids only.
create or replace function public.manager_candidate_ids()
returns setof uuid
language sql
stable
security definer
set search_path = public
as $$
  select distinct ur.user_id
  from public.user_roles ur
  join public.roles r on r.id = ur.role_id
  join public.profiles p on p.id = ur.user_id
  where p.status = 'active'
    and coalesce(r.in_manager_list, r.slug in ('manager', 'team_leader', 'hr', 'super_admin'));
$$;

revoke all on function public.manager_candidate_ids() from public;
grant execute on function public.manager_candidate_ids() to authenticated;
