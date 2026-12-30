-- Task master → Tasks (client, 30 Dec): "Agar hum yahaan se master bana rahe
-- hain, toh udhar show hona chahiye." A master task saved with people ticked
-- now puts a real task in each of those people's Tasks list.
--
-- Design (matches how the New task form already assigns to several people):
--   * One task row per person, linked to the master by tasks.template_id. Each
--     person keeps their own status, progress, approval and routine log, so one
--     person finishing does not finish anyone else's copy.
--   * The rows are created like a New task assigned by the person saving the
--     master: first status (Pending), 'assigned' (or 'self' for their own copy),
--     medium priority, no due date, bulk_key = the master's id so All Tasks
--     shows them as one expandable row. Assignees get the usual notification.
--   * No one ticked ("Everyone") creates nothing: the task is only offered in
--     the New task form, never assigned to the whole organisation.
--   * Saving again changes name / description / type / group on copies that
--     are still open. Finished (terminal) copies are left exactly as they are.
--   * A person unticked, a master made inactive or deleted: their copy is
--     removed only if nobody has touched it (still Pending, never accepted, no
--     progress, no remarks, no planning, no routine log, no status change).
--     Anything else stays with the person as history.
--   * A master task now has its own type (New / Routine). In a group that has a
--     type it must match the group; changing the group's type updates them.
-- Nothing here changes existing tasks; existing masters are synced separately
-- (after a preview) with  select public.sync_task_template(id) ...

-- 1. Type of a master task ---------------------------------------------------
alter table public.task_templates
  add column if not exists nature text not null default 'new';

alter table public.task_templates drop constraint if exists task_templates_nature_check;
alter table public.task_templates add constraint task_templates_nature_check
  check (nature in ('new', 'routine'));

-- Masters already in a Routine group are Routine tasks.
update public.task_templates t
   set nature = 'routine'
  from public.task_categories c
 where c.id = t.category_id and c.nature = 'routine' and t.nature <> 'routine';

-- A typed group only holds tasks of its type.
create or replace function public.task_template_type_fits_group()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_group_nature text;
begin
  select nature into v_group_nature from public.task_categories where id = new.category_id;
  if v_group_nature is not null and new.nature <> v_group_nature then
    raise exception 'This group is under % tasks, so its tasks must be % tasks too',
      initcap(v_group_nature), initcap(v_group_nature)
      using errcode = '23514';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_task_template_type_fits_group on public.task_templates;
create trigger trg_task_template_type_fits_group
  before insert or update of nature, category_id on public.task_templates
  for each row execute function public.task_template_type_fits_group();

-- 2. Link tasks to the master they came from ----------------------------------
alter table public.tasks
  add column if not exists template_id uuid
    references public.task_templates(id) on delete set null;

comment on column public.tasks.template_id is
  'Task master entry this task was created from (one task per person). NULL = created by hand.';

-- At most one task per person per master task (also the lookup index).
create unique index if not exists tasks_template_assignee
  on public.tasks (template_id, assignee_id)
  where template_id is not null;

-- Only the task master sync may set or change the link, so nobody can attach
-- their own task to a master (and have it renamed or removed by a sync).
create or replace function public.guard_task_template_link()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if current_user not in ('authenticated', 'anon') then return new; end if;
  if tg_op = 'INSERT' and new.template_id is not null then
    raise exception 'tasks from the task master are created by the task master'
      using errcode = '42501';
  end if;
  if tg_op = 'UPDATE' and new.template_id is distinct from old.template_id then
    raise exception 'the task master link cannot be changed' using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_guard_task_template_link on public.tasks;
create trigger trg_guard_task_template_link
  before insert or update of template_id on public.tasks
  for each row execute function public.guard_task_template_link();

-- 3. "Nobody has touched this task yet" -----------------------------------------
create or replace function public.task_is_untouched(p_task uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
      from public.tasks k
     where k.id = p_task
       and k.status_id = (select s.id from public.task_statuses s
                           order by s.sort_order, s.created_at limit 1)
       and k.accepted_at is null and k.rejected_at is null
       and k.submitted_at is null and k.completed_at is null
       and k.approved_at is null
       and coalesce(k.progress_percent, 0) = 0
  )
  and not exists (select 1 from public.task_routine_logs r where r.task_id = p_task)
  and not exists (select 1 from public.planning_slot_tasks p where p.task_id = p_task)
  and not exists (select 1 from public.planning_slots p where p.task_id = p_task)
  and not exists (select 1 from public.task_remarks r where r.task_id = p_task)
  and (select count(*) from public.task_status_history h where h.task_id = p_task) <= 1;
$$;

revoke all on function public.task_is_untouched(uuid) from public, anon, authenticated;

-- Remove one untouched copy (and its "New task assigned" notification).
create or replace function public.remove_untouched_task(p_task uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.task_is_untouched(p_task) then return false; end if;
  delete from public.notifications
   where kind = 'task_assigned' and payload ->> 'task_id' = p_task::text;
  delete from public.tasks where id = p_task;
  return true;
end;
$$;

revoke all on function public.remove_untouched_task(uuid) from public, anon, authenticated;

-- 4. Sync one master task to Tasks ------------------------------------------------
create or replace function public.sync_task_template(tid uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  t public.task_templates%rowtype;
  v_uid uuid := auth.uid();
  v_creator uuid;
  v_first_status uuid;
  v_ticked uuid[];
  v_create uuid[];
  v_created int := 0;
  v_updated int := 0;
  v_removed int := 0;
  v_kept int := 0;
  r record;
begin
  select * into t from public.task_templates where id = tid;
  if not found then
    return jsonb_build_object('created', 0, 'updated', 0, 'removed', 0, 'kept', 0);
  end if;

  -- People ticked on an active master (inactive master = nobody).
  v_ticked := case when t.is_active then
    array(select u.user_id from public.task_template_users u where u.template_id = tid)
  else '{}'::uuid[] end;
  -- Copies are only made for active employees.
  v_create := array(
    select p.id from public.profiles p
     where p.id = any (v_ticked) and coalesce(p.status, 'active') <> 'inactive'
  );

  -- Signed-in callers need the task master permission, and "Assign tasks to
  -- others" to hand the task to anyone but themselves. (Direct database
  -- sessions, e.g. the one-off sync of existing masters, have no auth.uid().)
  if v_uid is not null then
    if not public.has_permission('tasks.manage') then
      raise exception 'Not allowed to change the task master' using errcode = '42501';
    end if;
    if exists (select 1 from unnest(v_create) u where u <> v_uid)
       and not public.has_permission('tasks.assign') then
      raise exception 'You need the "Assign tasks to others" permission to give a master task to other people'
        using errcode = '42501';
    end if;
  end if;

  v_creator := coalesce(v_uid, t.created_by);
  select s.id into v_first_status from public.task_statuses s
   order by s.sort_order, s.created_at limit 1;

  -- People no longer ticked: remove untouched copies, keep the rest.
  for r in
    select id from public.tasks
     where template_id = tid
       and (assignee_id is null or not (assignee_id = any (v_ticked)))
  loop
    if public.remove_untouched_task(r.id) then
      v_removed := v_removed + 1;
    else
      v_kept := v_kept + 1;
    end if;
  end loop;

  -- Open copies follow the master's name, description, type and group.
  update public.tasks k
     set title = t.title, description = t.description,
         nature = t.nature, category_id = t.category_id
   where k.template_id = tid
     and not exists (select 1 from public.task_statuses s
                      where s.id = k.status_id and s.is_terminal)
     and (k.title, k.description, k.nature, k.category_id)
         is distinct from (t.title, t.description, t.nature, t.category_id);
  get diagnostics v_updated = row_count;

  -- Ticked people without a copy get one.
  if cardinality(v_create) > 0 then
    if v_creator is null or v_first_status is null then
      raise exception 'Cannot create tasks from the task master: no creator or task status';
    end if;
    insert into public.tasks
      (title, description, task_type, created_by, assignee_id, status_id, priority,
       category_id, nature, bulk_key, template_id)
    select t.title, t.description,
           case when u = v_creator then 'self' else 'assigned' end,
           v_creator, u, v_first_status, 'medium',
           t.category_id, t.nature, tid, tid
      from unnest(v_create) as u
     where not exists (select 1 from public.tasks k
                        where k.template_id = tid and k.assignee_id = u)
    on conflict do nothing;
    get diagnostics v_created = row_count;
  end if;

  return jsonb_build_object('created', v_created, 'updated', v_updated,
                            'removed', v_removed, 'kept', v_kept);
end;
$$;

revoke all on function public.sync_task_template(uuid) from public, anon;
grant execute on function public.sync_task_template(uuid) to authenticated;

-- 5. Delete a master task -------------------------------------------------------
-- Untouched copies go with it; copies someone has started stay (unlinked).
create or replace function public.delete_task_template(tid uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_removed int := 0;
  v_kept int := 0;
  r record;
begin
  if auth.uid() is not null and not public.has_permission('tasks.manage') then
    raise exception 'Not allowed to change the task master' using errcode = '42501';
  end if;
  if not exists (select 1 from public.task_templates where id = tid) then
    raise exception 'This task is no longer in the task master' using errcode = 'P0002';
  end if;
  for r in select id from public.tasks where template_id = tid loop
    if public.remove_untouched_task(r.id) then
      v_removed := v_removed + 1;
    else
      v_kept := v_kept + 1;
    end if;
  end loop;
  delete from public.task_templates where id = tid;
  return jsonb_build_object('removed', v_removed, 'kept', v_kept);
end;
$$;

revoke all on function public.delete_task_template(uuid) from public, anon;
grant execute on function public.delete_task_template(uuid) to authenticated;

-- 6. A group's type change carries to its master tasks (and their open copies) --
create or replace function public.task_group_type_to_templates()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  r record;
begin
  if new.nature is null or new.nature is not distinct from old.nature then return new; end if;
  for r in
    update public.task_templates set nature = new.nature
     where category_id = new.id and nature <> new.nature
    returning id
  loop
    perform public.sync_task_template(r.id);
  end loop;
  return new;
end;
$$;

drop trigger if exists trg_task_group_type_to_templates on public.task_categories;
create trigger trg_task_group_type_to_templates
  after update of nature on public.task_categories
  for each row execute function public.task_group_type_to_templates();
