-- Tasks: nobody approves their own work (2 Dec).
--
--   approve_task        refuses the assignee, and whoever submitted the task
--                       and then reassigned it (its creator and admins excepted)
--   update_task_status  completing needs approval, whatever the closing
--                       status is called; a self-task is completed by its owner
--   tasks               status, creator and approval fields change only through
--                       the task functions, not by a direct write
--   task_statuses       only an admin decides which statuses close a task
--
-- Admin = tasks.manage + tasks.view_all. An admin may still set a task to
-- Completed with Update, as asked on 1 Dec. No data is changed.

CREATE OR REPLACE FUNCTION public.approve_task(p_task uuid, p_remarks text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_user uuid := auth.uid();
  t public.tasks;
  v_from text;
  v_to uuid := public._task_status_id('completed');
begin
  if v_user is null then raise exception 'not authenticated'; end if;
  select * into t from public.tasks where id = p_task;
  if not found then raise exception 'task not found'; end if;
  if not public.is_task_approver_for(p_task, v_user) then
    raise exception 'only the reporting manager, task creator or an admin can approve';
  end if;

  -- Nobody approves their own work: not the assignee, and not whoever submitted
  -- it and then handed the task to someone else.
  if t.assignee_id = v_user then
    raise exception 'You cannot approve a task assigned to you. Its creator, your manager or an admin approves it.';
  end if;
  if t.created_by is distinct from v_user
     and not (public.has_permission('tasks.manage') and public.has_permission('tasks.view_all'))
     and v_user = (select h.changed_by from public.task_status_history h
                    where h.task_id = p_task
                      and h.to_status_id = public._task_status_id('awaiting_approval')
                    order by h.created_at desc, h.id desc limit 1) then
    raise exception 'You submitted this task, so someone else has to approve it.';
  end if;

  select slug into v_from from public.task_statuses where id = t.status_id;
  if v_from <> 'awaiting_approval' then
    raise exception 'task is not awaiting approval (current: %)', v_from;
  end if;

  update public.tasks set
    status_id = v_to,
    approved_at = now(),
    approved_by = v_user
  where id = p_task;

  insert into public.task_status_history (task_id, from_status_id, to_status_id, changed_by, remarks)
  values (p_task, t.status_id, v_to, v_user, coalesce(nullif(trim(coalesce(p_remarks, '')), ''), 'Approved'));

  return jsonb_build_object('ok', true);
end;
$function$;

CREATE OR REPLACE FUNCTION public.update_task_status(p_task uuid, p_status uuid, p_remarks text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_user uuid := auth.uid();
  t public.tasks;
  v_target_slug text;
  v_target_terminal boolean;
  -- Employees may hold tasks.manage; an admin also sees every task.
  v_admin boolean := public.has_permission('tasks.manage') and public.has_permission('tasks.view_all');
begin
  if v_user is null then raise exception 'not authenticated'; end if;
  select * into t from public.tasks where id = p_task;
  if not found then raise exception 'task not found'; end if;
  if not (t.created_by = v_user or t.assignee_id = v_user or public.has_permission('tasks.manage')) then
    raise exception 'not allowed to update this task';
  end if;

  select slug, is_terminal into v_target_slug, v_target_terminal
    from public.task_statuses where id = p_status;

  if v_target_slug is null then raise exception 'unknown status'; end if;

  -- Self-tasks keep the old shortcut. Assigned tasks go through submit and
  -- approval, except that an admin may complete them directly.
  if not v_admin and t.created_by is distinct from t.assignee_id
     and v_target_terminal
     and v_target_slug <> 'rejected' then
    raise exception 'This task needs approval: submit it, and its creator or an admin will complete it.';
  end if;

  if not v_admin and t.created_by is distinct from v_user
     and v_target_terminal and v_target_slug <> 'rejected' then
    raise exception 'Only the owner of this task or an admin can complete it.';
  end if;

  update public.tasks set
    status_id = p_status,
    approved_at = case when v_target_slug = 'completed' and t.created_by is distinct from t.assignee_id
                       then now() else approved_at end,
    approved_by = case when v_target_slug = 'completed' and t.created_by is distinct from t.assignee_id
                       then v_user else approved_by end
  where id = p_task;
  insert into public.task_status_history (task_id, from_status_id, to_status_id, changed_by, remarks)
  values (p_task, t.status_id, p_status, v_user, p_remarks);

  return jsonb_build_object('ok', true);
end;
$function$;

create or replace function public.guard_task_write()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  if current_user not in ('authenticated', 'anon') then return new; end if;
  if tg_op = 'INSERT' then
    if new.approved_by is not null or new.approved_at is not null or new.submitted_at is not null then
      raise exception 'a new task cannot already be approved' using errcode = '42501';
    end if;
    return new;
  end if;
  if (new.status_id, new.created_by, new.approved_by, new.approved_at, new.submitted_at,
      new.accepted_at, new.rejected_at, new.completed_at)
     is distinct from
     (old.status_id, old.created_by, old.approved_by, old.approved_at, old.submitted_at,
      old.accepted_at, old.rejected_at, old.completed_at) then
    raise exception 'use the task actions to change a task''s status' using errcode = '42501';
  end if;
  return new;
end;
$$;
drop trigger if exists trg_guard_task_write on public.tasks;
create trigger trg_guard_task_write before insert or update on public.tasks
  for each row execute function public.guard_task_write();

create or replace function public.guard_task_status_master()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  if current_user not in ('authenticated', 'anon')
     or (public.has_permission('tasks.manage') and public.has_permission('tasks.view_all')) then
    return new;
  end if;
  if (tg_op = 'INSERT' and new.is_terminal)
     or (tg_op = 'UPDATE' and (new.is_terminal, new.slug) is distinct from (old.is_terminal, old.slug)) then
    raise exception 'only an admin can decide which statuses close a task' using errcode = '42501';
  end if;
  return new;
end;
$$;
drop trigger if exists trg_guard_task_status_master on public.task_statuses;
create trigger trg_guard_task_status_master before insert or update on public.task_statuses
  for each row execute function public.guard_task_status_master();
