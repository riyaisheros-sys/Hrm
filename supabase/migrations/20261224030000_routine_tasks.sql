-- Routine Task vs New Task (client, 17 Dec: "Routine Task aur New Task (Task
-- Accountability) classification ... Routine Task ki daily working complete
-- hone par main Task close nahi hona chahiye").
--
-- tasks.nature  'new' (one-off, closes when done; the default, so every
--               existing task stays exactly as it is) or 'routine' (daily work
--               that stays open).
-- task_routine_logs  one row per routine task per day it was done (from the
--               task's "Done today" or from a planning slot at 100%).
-- submit_task   on a routine task records today's work instead of closing it.
--               Closing a routine task for good is done by its creator or a
--               task manager with a status change, as before.
-- Adds a column (with a default), a table and functions; no existing row is
-- changed.

alter table public.tasks
  add column if not exists nature text not null default 'new';
alter table public.tasks drop constraint if exists tasks_nature_check;
alter table public.tasks add constraint tasks_nature_check check (nature in ('new', 'routine'));
create index if not exists idx_tasks_nature on public.tasks(nature) where nature = 'routine';

create table if not exists public.task_routine_logs (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks(id) on delete cascade,
  user_id uuid references public.profiles(id) on delete set null,
  log_date date not null,
  note text,
  source text not null default 'task' check (source in ('task', 'planning')),
  created_at timestamptz not null default now(),
  unique (task_id, log_date)
);
create index if not exists idx_task_routine_logs_date on public.task_routine_logs(log_date desc);
alter table public.task_routine_logs enable row level security;

-- Visible to whoever can see the task (the tasks policy applies inside).
drop policy if exists task_routine_logs_select on public.task_routine_logs;
create policy task_routine_logs_select on public.task_routine_logs for select to authenticated
  using (exists (select 1 from public.tasks t where t.id = task_id));
-- Written only through log_routine_work(); the person who logged a day may
-- remove it (undo).
drop policy if exists task_routine_logs_delete on public.task_routine_logs;
create policy task_routine_logs_delete on public.task_routine_logs for delete to authenticated
  using (user_id = auth.uid());
grant select, delete on public.task_routine_logs to authenticated;

-- Today in the company's time zone.
create or replace function public.company_today()
returns date
language sql
stable
security definer
set search_path = public
as $$
  select (now() at time zone coalesce(
    (select timezone from public.attendance_config limit 1), 'Asia/Kolkata'))::date;
$$;
grant execute on function public.company_today() to authenticated;

-- Record a day's work on a routine task. The task stays open.
create or replace function public.log_routine_work(
  p_task uuid,
  p_date date default null,
  p_note text default null,
  p_source text default 'task'
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  t public.tasks;
  v_date date := coalesce(p_date, public.company_today());
  v_terminal boolean;
  v_slug text;
begin
  if v_user is null then raise exception 'not authenticated'; end if;
  select * into t from public.tasks where id = p_task;
  if not found then raise exception 'task not found'; end if;
  if t.nature <> 'routine' then raise exception 'not a routine task'; end if;
  if t.assignee_id is distinct from v_user and t.created_by is distinct from v_user
     and not public.has_permission('tasks.manage') then
    raise exception 'only the assignee can log work on this task';
  end if;
  select is_terminal into v_terminal from public.task_statuses where id = t.status_id;
  if coalesce(v_terminal, false) then raise exception 'this routine task is closed'; end if;
  if v_date > public.company_today() then raise exception 'cannot log work for a future day'; end if;

  -- First day of work moves a not-yet-started routine task to In progress.
  select slug into v_slug from public.task_statuses where id = t.status_id;
  if v_slug in ('pending', 'accepted') and public._task_status_id('in_progress') is not null then
    update public.tasks set status_id = public._task_status_id('in_progress') where id = p_task;
    insert into public.task_status_history (task_id, from_status_id, to_status_id, changed_by, remarks)
    values (p_task, t.status_id, public._task_status_id('in_progress'), v_user, 'Routine work started');
  end if;

  insert into public.task_routine_logs (task_id, user_id, log_date, note, source)
  values (p_task, v_user, v_date, nullif(trim(coalesce(p_note, '')), ''),
          case when p_source = 'planning' then 'planning' else 'task' end)
  on conflict (task_id, log_date) do update
    set note = coalesce(excluded.note, task_routine_logs.note);

  return jsonb_build_object('ok', true, 'status', 'routine_logged', 'date', v_date);
end;
$$;
grant execute on function public.log_routine_work(uuid, date, text, text) to authenticated;

-- submit_task: unchanged for new tasks; on a routine task it records today's
-- work and leaves the task open.
create or replace function public.submit_task(p_task uuid, p_remarks text default null)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  t public.tasks;
  v_from text;
  v_target text;
  v_to uuid;
begin
  if v_user is null then raise exception 'not authenticated'; end if;
  select * into t from public.tasks where id = p_task;
  if not found then raise exception 'task not found'; end if;
  if t.assignee_id <> v_user then raise exception 'only the assignee can submit this task'; end if;

  if t.nature = 'routine' then
    return public.log_routine_work(p_task, null, p_remarks, 'task');
  end if;

  select slug into v_from from public.task_statuses where id = t.status_id;
  if v_from not in ('accepted', 'in_progress', 'rework', 'on_hold') then
    raise exception 'task cannot be submitted from status %', v_from;
  end if;

  -- Self-tasks: no approver needed → close directly.
  if t.created_by = t.assignee_id then
    v_target := 'completed';
  else
    v_target := 'awaiting_approval';
  end if;
  v_to := public._task_status_id(v_target);

  update public.tasks set
    status_id = v_to,
    submitted_at = now(),
    approved_at = case when v_target = 'completed' then now() else approved_at end,
    approved_by = case when v_target = 'completed' then v_user else approved_by end
  where id = p_task;

  insert into public.task_status_history (task_id, from_status_id, to_status_id, changed_by, remarks)
  values (p_task, t.status_id, v_to, v_user,
          coalesce(nullif(trim(coalesce(p_remarks, '')), ''),
                   case when v_target = 'completed' then 'Self-task completed' else 'Submitted for approval' end));

  return jsonb_build_object('ok', true, 'status', v_target);
end;
$$;
