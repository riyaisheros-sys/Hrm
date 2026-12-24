-- Move sidebar tabs between sections (client, 17 Dec: "Tabs ko ek module se
-- dusre module mein move karna"). Per user and view: which section each tab
-- sits in, and the user's own named sections. Defaults keep today's layout.
alter table public.sidebar_preferences
  add column if not exists item_groups jsonb not null default '{}'::jsonb,
  add column if not exists custom_sections jsonb not null default '[]'::jsonb;

alter table public.sidebar_preferences drop constraint if exists sidebar_preferences_item_groups_shape;
alter table public.sidebar_preferences add constraint sidebar_preferences_item_groups_shape
  check (jsonb_typeof(item_groups) = 'object' and jsonb_typeof(custom_sections) = 'array');
