-- Training Management (client, 17 Dec, 9 points):
--  1 Training Category Master, Objective, Expected Outcome
--  2 Expected Completion Date, Mandatory / Optional
--  3 Topics with content, video links, documents and learning materials
--  4 Employee learning, feedback and practical working update
--  5 Optional assessment
--  6 Optional acknowledgement, separate completion status
--  7 Certificate add / edit / replace / generate / upload / view / download
--  8 Employee view: certificate with issue date
--  9 Training history, learning outcome and assessment monitoring
-- New columns all have defaults that keep today's behaviour; no existing row
-- is changed. Employees can no longer edit admin-only fields of their own
-- assignment (score, result, certificate, due date) — before, the update
-- policy let them change any column of their own row.

-- 1. Category master ----------------------------------------------------------
create table if not exists public.training_categories (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[a-z0-9_]+$'),
  name text not null,
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.training_categories enable row level security;
drop policy if exists training_categories_select on public.training_categories;
create policy training_categories_select on public.training_categories for select to authenticated using (true);
drop policy if exists training_categories_write on public.training_categories;
create policy training_categories_write on public.training_categories for all to authenticated
  using (public.has_permission('users.manage') or public.has_permission('training.manage'))
  with check (public.has_permission('users.manage') or public.has_permission('training.manage'));
drop trigger if exists trg_training_categories_updated on public.training_categories;
create trigger trg_training_categories_updated before update on public.training_categories
  for each row execute function public.set_updated_at();
drop trigger if exists trg_training_categories_audit on public.training_categories;
create trigger trg_training_categories_audit after insert or update or delete on public.training_categories
  for each row execute function public.audit_master_change();
grant select, insert, update, delete on public.training_categories to authenticated;

insert into public.training_categories (code, name, sort_order) values
  ('induction', 'Induction', 1),
  ('technical', 'Technical', 2),
  ('soft_skills', 'Soft skills', 3),
  ('compliance', 'Compliance', 4),
  ('product', 'Product', 5),
  ('safety', 'Safety', 6)
on conflict (code) do nothing;

-- Module settings -------------------------------------------------------------
alter table public.training_modules
  add column if not exists category text,
  add column if not exists objective text,
  add column if not exists expected_outcome text,
  add column if not exists is_mandatory boolean not null default true,
  add column if not exists default_days integer check (default_days is null or default_days between 0 and 3650),
  add column if not exists has_assessment boolean not null default false,
  add column if not exists pass_mark numeric check (pass_mark is null or pass_mark between 0 and 100),
  add column if not exists requires_ack boolean not null default true;

-- 3. Topics -------------------------------------------------------------------
create table if not exists public.training_topics (
  id uuid primary key default gen_random_uuid(),
  module_id uuid not null references public.training_modules(id) on delete cascade,
  sort_order integer not null default 0,
  title text not null check (length(btrim(title)) > 0),
  content text not null default '',
  video_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_training_topics_module on public.training_topics(module_id, sort_order);
alter table public.training_topics enable row level security;
drop policy if exists training_topics_select on public.training_topics;
create policy training_topics_select on public.training_topics for select to authenticated
  using (
    public.has_permission('training.manage')
    or exists (select 1 from public.training_assignments a
               where a.module_id = training_topics.module_id and a.user_id = auth.uid())
  );
drop policy if exists training_topics_write on public.training_topics;
create policy training_topics_write on public.training_topics for all to authenticated
  using (public.has_permission('training.manage')) with check (public.has_permission('training.manage'));
drop trigger if exists trg_training_topics_updated on public.training_topics;
create trigger trg_training_topics_updated before update on public.training_topics
  for each row execute function public.set_updated_at();
grant select, insert, update, delete on public.training_topics to authenticated;

-- Materials: a file or a link, optionally under a topic.
alter table public.training_attachments
  add column if not exists topic_id uuid references public.training_topics(id) on delete cascade,
  add column if not exists url text;
alter table public.training_attachments alter column storage_path drop not null;
alter table public.training_attachments drop constraint if exists training_attachments_file_or_link;
alter table public.training_attachments add constraint training_attachments_file_or_link
  check (storage_path is not null or url is not null);

-- Assignments -----------------------------------------------------------------
alter table public.training_assignments
  add column if not exists due_date date,
  add column if not exists started_at timestamptz,
  add column if not exists topics_done uuid[] not null default '{}',
  add column if not exists learning_notes text,
  add column if not exists practical_work text,
  add column if not exists feedback_rating integer check (feedback_rating is null or feedback_rating between 1 and 5),
  add column if not exists feedback text,
  add column if not exists feedback_at timestamptz,
  add column if not exists assessed_at timestamptz,
  add column if not exists certificate_path text,
  add column if not exists certificate_name text,
  add column if not exists certificate_no text,
  add column if not exists certificate_issued_at date;

-- 6. Completion status is separate from acknowledgement: in_progress is added;
-- 'acknowledged' stays valid for existing rows (it means completed + acknowledged).
alter table public.training_assignments drop constraint if exists training_assignments_status_check;
alter table public.training_assignments add constraint training_assignments_status_check
  check (status in ('assigned', 'in_progress', 'completed', 'acknowledged'));

-- Employees update only their own progress, learning and feedback.
create or replace function public.training_assignment_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- Feedback time is set by the database, for everyone.
  if new.feedback is distinct from old.feedback or new.feedback_rating is distinct from old.feedback_rating then
    new.feedback_at := now();
  else
    new.feedback_at := old.feedback_at;
  end if;
  if public.has_permission('training.manage') then
    if new.assessment_score is distinct from old.assessment_score
       or new.assessment_result is distinct from old.assessment_result then
      new.assessed_at := now();
    end if;
    return new;
  end if;
  if new.module_id is distinct from old.module_id
     or new.user_id is distinct from old.user_id
     or new.assigned_by is distinct from old.assigned_by
     or new.assigned_at is distinct from old.assigned_at
     or new.due_date is distinct from old.due_date
     or new.assessment_score is distinct from old.assessment_score
     or new.assessment_result is distinct from old.assessment_result
     or new.assessed_at is distinct from old.assessed_at
     or new.certificate_issued is distinct from old.certificate_issued
     or new.certificate_path is distinct from old.certificate_path
     or new.certificate_name is distinct from old.certificate_name
     or new.certificate_no is distinct from old.certificate_no
     or new.certificate_issued_at is distinct from old.certificate_issued_at then
    raise exception 'only a training manager can change the assessment, certificate or due date';
  end if;
  return new;
end;
$$;
drop trigger if exists trg_training_assignment_guard on public.training_assignments;
create trigger trg_training_assignment_guard before update on public.training_assignments
  for each row execute function public.training_assignment_guard();

-- Notify the employee when a training is assigned.
create or replace function public.notify_training_assigned()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  m public.training_modules;
begin
  if new.user_id = auth.uid() then return new; end if;
  select * into m from public.training_modules where id = new.module_id;
  insert into public.notifications (user_id, kind, title, body, link, payload)
  values (
    new.user_id,
    'training_assigned',
    'Training assigned: ' || coalesce(m.title, 'Training'),
    concat_ws(' · ',
      case when m.is_mandatory then 'Mandatory' else 'Optional' end,
      case when new.due_date is not null then 'Complete by ' || to_char(new.due_date, 'DD-MM-YYYY') end),
    '/training',
    jsonb_build_object('assignment_id', new.id, 'module_id', new.module_id)
  );
  return new;
end;
$$;
drop trigger if exists trg_notify_training_assigned on public.training_assignments;
create trigger trg_notify_training_assigned after insert on public.training_assignments
  for each row execute function public.notify_training_assigned();

-- 7. Certificates: documents bucket, folder training-certificates/<user>/...
-- Training managers write; the employee and training managers read.
drop policy if exists training_cert_insert on storage.objects;
create policy training_cert_insert on storage.objects for insert to authenticated
  with check (
    bucket_id = 'documents'
    and (storage.foldername(name))[1] = 'training-certificates'
    and public.has_permission('training.manage')
  );
drop policy if exists training_cert_select on storage.objects;
create policy training_cert_select on storage.objects for select to authenticated
  using (
    bucket_id = 'documents'
    and (storage.foldername(name))[1] = 'training-certificates'
    and ((storage.foldername(name))[2] = auth.uid()::text or public.has_permission('training.manage'))
  );
drop policy if exists training_cert_delete on storage.objects;
create policy training_cert_delete on storage.objects for delete to authenticated
  using (
    bucket_id = 'documents'
    and (storage.foldername(name))[1] = 'training-certificates'
    and public.has_permission('training.manage')
  );
