-- A rejected task is closed but not completed: it gets no completion date and
-- its progress is left as it was. Any other closing status (Completed, or a
-- custom one) still stamps the completion date and 100% progress.
-- Replaces one trigger function; the tidy-up below changes no rows on
-- production today (there are no rejected tasks).
create or replace function public.task_sync_completion()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_done boolean;
  v_was_done boolean := false;
begin
  select is_terminal and slug is distinct from 'rejected' into v_done
    from public.task_statuses where id = new.status_id;
  if tg_op = 'UPDATE' then
    select is_terminal and slug is distinct from 'rejected' into v_was_done
      from public.task_statuses where id = old.status_id;
  end if;

  if coalesce(v_done, false) then
    if not coalesce(v_was_done, false) then
      new.completed_at := coalesce(new.completed_at, now());
      new.progress_percent := 100;
    end if;
  else
    new.completed_at := null;
  end if;
  return new;
end;
$$;

update public.tasks t
   set completed_at = null
  from public.task_statuses s
 where s.id = t.status_id and s.slug = 'rejected' and t.completed_at is not null;
