-- Individual heading colours (client, 30 Dec): "Humein headings ka colour change
-- karna hai … Left side mein Entries ko highlight karna hai ya Reports ko."
--
-- Two scopes, following the settings that already exist:
--   * Centralized Masters section headings (People, Tasks, …) are part of the
--     organisation's shared setup, like the table heading colour stored next
--     to them in app_appearance: one set for everyone, changed by users.manage.
--   * Sidebar section headings (Entries, Reports and the user's own sections)
--     belong to each person's sidebar layout, which is saved per user and view
--     in sidebar_preferences: each person colours their own.
-- Each value is a JSON object: { "<heading key>": { "text": "#rrggbb", "bg": "#rrggbb" } }.
-- New columns only; existing rows get an empty object and nothing else changes.

alter table public.app_appearance
  add column if not exists heading_colors jsonb not null default '{}'::jsonb;

alter table public.app_appearance drop constraint if exists app_appearance_heading_colors_shape;
alter table public.app_appearance add constraint app_appearance_heading_colors_shape
  check (jsonb_typeof(heading_colors) = 'object');

comment on column public.app_appearance.heading_colors is
  'Centralized Masters section heading colours for everyone: {"masters:<Section>": {"text": hex, "bg": hex}}.';

alter table public.sidebar_preferences
  add column if not exists heading_colors jsonb not null default '{}'::jsonb;

alter table public.sidebar_preferences drop constraint if exists sidebar_preferences_heading_colors_shape;
alter table public.sidebar_preferences add constraint sidebar_preferences_heading_colors_shape
  check (jsonb_typeof(heading_colors) = 'object');

comment on column public.sidebar_preferences.heading_colors is
  'This user''s sidebar section heading colours: {"<section id>": {"text": hex, "bg": hex}}.';
