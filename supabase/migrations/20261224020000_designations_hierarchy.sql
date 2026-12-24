-- Departments, sub-departments (teams) and designations are managed in one
-- module (client, 17 Dec). Whoever manages the org structure (hierarchy.manage)
-- may now also add, rename, turn off and delete designations, alongside the
-- existing users.manage / appraisal.manage rights. Policy change only.

drop policy if exists designations_write on public.designations;
create policy designations_write on public.designations for all to authenticated
  using (
    public.has_permission('users.manage')
    or public.has_permission('appraisal.manage')
    or public.has_permission('hierarchy.manage')
  )
  with check (
    public.has_permission('users.manage')
    or public.has_permission('appraisal.manage')
    or public.has_permission('hierarchy.manage')
  );
