-- Company-format documents (client, 17 Dec: "Company ke required format ke
-- according Documents Create, Edit aur Attach karne ki complete
-- functionality").
--  * document_format: one company letter format (logo, letterhead, footer,
--    signatory, signature and seal) used by every generated letter.
--  * employee_documents.content / template_id / ref_no: a letter made from a
--    template keeps its text, so it can be opened, edited and attached again
--    (as the next version).
-- No existing row is changed.

create table if not exists public.document_format (
  id boolean primary key default true check (id),
  company_name text not null default '',
  letterhead text not null default '',
  logo text not null default '' check (logo = '' or (logo ~ '^data:image/(png|jpeg|webp);base64,' and length(logo) <= 600000)),
  footer text not null default '',
  signatory_name text not null default '',
  signatory_title text not null default '',
  signature_image text not null default '' check (signature_image = '' or (signature_image ~ '^data:image/(png|jpeg|webp);base64,' and length(signature_image) <= 600000)),
  seal_image text not null default '' check (seal_image = '' or (seal_image ~ '^data:image/(png|jpeg|webp);base64,' and length(seal_image) <= 600000)),
  ref_prefix text not null default '' check (length(ref_prefix) <= 20),
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles(id) on delete set null
);
alter table public.document_format enable row level security;
drop policy if exists document_format_select on public.document_format;
create policy document_format_select on public.document_format for select to authenticated using (true);
drop policy if exists document_format_write on public.document_format;
create policy document_format_write on public.document_format for all to authenticated
  using (
    public.has_permission('users.manage') or public.has_permission('onboarding.manage')
    or public.has_permission('lifecycle.manage') or public.has_permission('documents.manage')
  )
  with check (
    public.has_permission('users.manage') or public.has_permission('onboarding.manage')
    or public.has_permission('lifecycle.manage') or public.has_permission('documents.manage')
  );
drop trigger if exists trg_document_format_updated on public.document_format;
create trigger trg_document_format_updated before update on public.document_format
  for each row execute function public.set_updated_at();
grant select, insert, update on public.document_format to authenticated;

alter table public.employee_documents
  add column if not exists content text,
  add column if not exists template_id uuid references public.onboarding_templates(id) on delete set null,
  add column if not exists ref_no text check (ref_no is null or length(ref_no) <= 60);
