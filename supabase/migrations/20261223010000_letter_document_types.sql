-- Letter templates (Onboarding: joining letters, Lifecycle: exit letters) take
-- their document types from the Document Types master instead of a fixed list.
--
-- * document_types.letter_stage marks which types are joining or exit letters
--   (empty = an uploaded document only, e.g. Aadhaar).
-- * The seven letter types the templates already used are added to the master
--   (nothing happens to a code that already exists).
-- * onboarding_templates.doc_type may hold any type code, not just the 11 fixed ones.
-- * Lifecycle managers may add and rename exit letter types, and onboarding
--   managers joining letter types, without the Documents permission. Deleting a
--   type stays with the Documents permission (Masters / Doc Vault).
-- No existing row is removed; existing rows only get the new column filled in.

alter table public.document_types
  add column if not exists letter_stage text check (letter_stage in ('joining', 'exit'));

update public.document_types set letter_stage = 'joining'
 where code in ('offer', 'appointment') and letter_stage is null;
update public.document_types set letter_stage = 'exit'
 where code in ('experience', 'relieving') and letter_stage is null;

-- New types go after the existing ones in the Masters order.
insert into public.document_types (code, name, letter_stage, sort_order)
select v.code, v.name, v.stage,
       (select coalesce(max(sort_order), 0) from public.document_types) + v.n
  from (values
    (1, 'joining', 'Joining letter', 'joining'),
    (2, 'nda', 'NDA', 'joining'),
    (3, 'contract', 'Employment contract', 'joining'),
    (4, 'confidentiality', 'Confidentiality agreement', 'joining'),
    (5, 'welcome', 'Welcome letter', 'joining'),
    (6, 'no_due', 'No-due certificate', 'exit'),
    (7, 'exit_other', 'Other exit letter', 'exit')
  ) as v(n, code, name, stage)
on conflict (code) do nothing;

alter table public.onboarding_templates drop constraint if exists onboarding_templates_doc_type_check;
alter table public.onboarding_templates add constraint onboarding_templates_doc_type_check
  check (doc_type ~ '^[a-z0-9_]+$');

drop policy if exists document_types_insert on public.document_types;
create policy document_types_insert on public.document_types for insert to authenticated
  with check (
    public.has_module_action('documents', 'add')
    or (letter_stage = 'exit' and public.has_permission('lifecycle.manage'))
    or (letter_stage = 'joining' and public.has_permission('onboarding.manage'))
  );

drop policy if exists document_types_update on public.document_types;
create policy document_types_update on public.document_types for update to authenticated
  using (
    public.has_module_action('documents', 'edit')
    or (letter_stage = 'exit' and public.has_permission('lifecycle.manage'))
    or (letter_stage = 'joining' and public.has_permission('onboarding.manage'))
  )
  with check (
    public.has_module_action('documents', 'edit')
    or (letter_stage = 'exit' and public.has_permission('lifecycle.manage'))
    or (letter_stage = 'joining' and public.has_permission('onboarding.manage'))
  );
