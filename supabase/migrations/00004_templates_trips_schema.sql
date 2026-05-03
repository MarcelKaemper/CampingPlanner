-- Templates: a named, reusable list of items with quantities
create table public.templates (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  name        text not null,
  description text,
  archived_at timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index templates_user_id_idx on public.templates(user_id);
create trigger templates_touch before update on public.templates
  for each row execute function public.touch_updated_at();

-- Template items: which library items a template includes, with quantity
create table public.template_items (
  template_id uuid not null references public.templates(id) on delete cascade,
  item_id     uuid not null references public.items(id) on delete restrict,
  quantity    int not null default 1,
  primary key (template_id, item_id)
);
create index template_items_item_id_idx on public.template_items(item_id);

-- Trips: a planned packing session
create table public.trips (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  name        text not null,
  date_from   date,
  date_to     date,
  archived_at timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index trips_user_id_idx on public.trips(user_id);
create trigger trips_touch before update on public.trips
  for each row execute function public.touch_updated_at();

-- Trip items: per-trip rows with quantity, note, and packed state
create table public.trip_items (
  id          uuid primary key default gen_random_uuid(),
  trip_id     uuid not null references public.trips(id) on delete cascade,
  item_id     uuid not null references public.items(id) on delete restrict,
  quantity    int not null default 1,
  note        text,
  packed      boolean not null default false,
  sort_order  int not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (trip_id, item_id)
);
create index trip_items_trip_id_idx on public.trip_items(trip_id);
create index trip_items_item_id_idx on public.trip_items(item_id);
create trigger trip_items_touch before update on public.trip_items
  for each row execute function public.touch_updated_at();

-- RLS: templates, trips scoped to user_id; join tables enforced via parent row ownership
alter table public.templates      enable row level security;
alter table public.template_items enable row level security;
alter table public.trips          enable row level security;
alter table public.trip_items     enable row level security;

create policy "templates: owner can select" on public.templates
  for select using (user_id = auth.uid());
create policy "templates: owner can insert" on public.templates
  for insert with check (user_id = auth.uid());
create policy "templates: owner can update" on public.templates
  for update using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "templates: owner can delete" on public.templates
  for delete using (user_id = auth.uid());

create policy "template_items: owner can select" on public.template_items
  for select using (
    exists (select 1 from public.templates t
            where t.id = template_items.template_id and t.user_id = auth.uid())
  );
create policy "template_items: owner can write" on public.template_items
  for all using (
    exists (select 1 from public.templates t
            where t.id = template_items.template_id and t.user_id = auth.uid())
  ) with check (
    exists (select 1 from public.templates t
            where t.id = template_items.template_id and t.user_id = auth.uid())
  );

create policy "trips: owner can select" on public.trips
  for select using (user_id = auth.uid());
create policy "trips: owner can insert" on public.trips
  for insert with check (user_id = auth.uid());
create policy "trips: owner can update" on public.trips
  for update using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "trips: owner can delete" on public.trips
  for delete using (user_id = auth.uid());

create policy "trip_items: owner can select" on public.trip_items
  for select using (
    exists (select 1 from public.trips t
            where t.id = trip_items.trip_id and t.user_id = auth.uid())
  );
create policy "trip_items: owner can write" on public.trip_items
  for all using (
    exists (select 1 from public.trips t
            where t.id = trip_items.trip_id and t.user_id = auth.uid())
  ) with check (
    exists (select 1 from public.trips t
            where t.id = trip_items.trip_id and t.user_id = auth.uid())
  );
