-- Task updates by an admin (client, 1 Dec): "Task ko admin update karna chahe
-- to update ho jaye". An admin (tasks.manage + tasks.view_all) can set an
-- assigned task to Completed directly; who approved it and when is recorded,
-- and the change is in the task's history as before. Everyone else still
-- submits for approval. Replaces one function; no data is changed.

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
     and v_target_slug = 'completed' then
    raise exception 'This task needs approval: submit it, and its creator or an admin will complete it.';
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
