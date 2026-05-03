# Templates, Trips & Packing View Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add the templates and trips domain on top of Plan 1's library, plus the packing view that drives the actual day-to-day use of the app.

**Architecture:** Extend the same Next.js + Supabase pattern from Plan 1: SQL migrations + RLS, plain TypeScript data-layer functions, TanStack Query in the UI. Multi-step writes go through Postgres RPCs (matching the `archive_category_with_reassign` pattern introduced at the end of Plan 1). Uses joined Supabase selects to read trip rows together with their underlying item metadata in one round-trip.

**Tech Stack:** Next.js 16 App Router, TypeScript, Tailwind, TanStack Query v5, `@supabase/ssr`, `@supabase/supabase-js`, Vitest + Testing Library, Playwright.

**Spec:** `docs/superpowers/specs/2026-05-01-camping-checklist-design.md`
**Predecessor plan:** `docs/superpowers/plans/2026-05-01-foundation-and-library.md`

---

## File Structure

### New / modified files

```
camping-checklist/
├── supabase/migrations/
│   ├── 00004_templates_trips_schema.sql      (new)
│   └── 00005_trip_rpcs.sql                   (new)
├── src/
│   ├── app/
│   │   ├── layout.tsx                        (modify: mount <Header>)
│   │   ├── trips/
│   │   │   ├── page.tsx                      (new: list)
│   │   │   ├── TripList.tsx                  (new)
│   │   │   ├── new/
│   │   │   │   ├── page.tsx                  (new)
│   │   │   │   └── NewTripFlow.tsx           (new)
│   │   │   └── [id]/
│   │   │       ├── page.tsx                  (new: packing view shell)
│   │   │       ├── PackingView.tsx           (new)
│   │   │       ├── TripItemRow.tsx           (new)
│   │   │       ├── AddItemInline.tsx         (new)
│   │   │       └── ProgressBar.tsx           (new)
│   │   ├── templates/
│   │   │   ├── page.tsx                      (new: list)
│   │   │   ├── TemplateList.tsx              (new)
│   │   │   └── [id]/
│   │   │       ├── page.tsx                  (new: editor shell)
│   │   │       └── TemplateEditor.tsx        (new)
│   │   └── library/page.tsx                  (no change)
│   ├── components/
│   │   └── Header.tsx                        (new)
│   ├── data/
│   │   ├── templates.ts                      (new)
│   │   ├── trips.ts                          (new)
│   │   └── trip-items.ts                     (new)
│   └── lib/
│       └── query-keys.ts                     (modify: add templates, trips, tripItems)
└── tests/
    ├── unit/
    │   ├── templates.test.ts                 (new)
    │   ├── trips.test.ts                     (new)
    │   └── trip-items.test.ts                (new)
    ├── component/
    │   └── PackingView.test.tsx              (new)
    └── e2e/
        └── trip-flow.spec.ts                 (new)
```

### Responsibilities

- `src/data/templates.ts` — CRUD over `templates` and `template_items`. Reads use `.select("*, items:items(*)")` joined patterns. All multi-row updates that need atomicity go through RPCs.
- `src/data/trips.ts` — CRUD over `trips`. Wraps the four RPCs (`create_trip_from_template`, `create_trip_from_trip`, `save_trip_as_template`, `reset_trip`).
- `src/data/trip-items.ts` — CRUD over `trip_items`. Includes joined reads that return the item's name + `category_id` alongside trip-specific fields (quantity, note, packed).
- `src/components/Header.tsx` — global nav + sign-out. Mounted in root layout.
- `src/app/trips/[id]/PackingView.tsx` — the highest-stakes screen; orchestrates queries + mutations for the trip detail experience. Decomposed so child components (`TripItemRow`, `AddItemInline`, `ProgressBar`) can be reasoned about and tested independently.
- All new tables follow the Plan-1 pattern: `user_id` not null, `archived_at` nullable, `created_at`/`updated_at` with triggers, RLS scoped to `auth.uid()`.

### Patterns reused from Plan 1

- Soft-delete via `archived_at`; default queries filter `archived_at IS NULL`.
- Data functions take `client` as first parameter for testability.
- Tests use `tests/_helpers/supabase.ts::createTestUser` for ephemeral users.
- `useQuery` + `useMutation` in components, with `qc.invalidateQueries` on success.

---

## Task 1: Schema migration for templates and trips

**Files:**
- Create: `supabase/migrations/00004_templates_trips_schema.sql`

- [ ] **Step 1: Write the migration**

Create `supabase/migrations/00004_templates_trips_schema.sql`:

```sql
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
```

- [ ] **Step 2: Apply the migration**

Run:
```bash
npx supabase db reset
```
Expected: all four migrations apply with no errors.

- [ ] **Step 3: Commit**

```bash
git add supabase/migrations/00004_templates_trips_schema.sql
git commit -m "Add templates, trips, and join tables with RLS"
```

---

## Task 2: RPC functions for trip operations

**Files:**
- Create: `supabase/migrations/00005_trip_rpcs.sql`

These RPCs make multi-row trip operations atomic and reusable from the data layer.

- [ ] **Step 1: Write the migration**

Create `supabase/migrations/00005_trip_rpcs.sql`:

```sql
-- Create a trip seeded from a template's items
create or replace function public.create_trip_from_template(
  p_template_id uuid,
  p_name        text,
  p_date_from   date,
  p_date_to     date
) returns uuid
language plpgsql
security invoker
as $$
declare
  v_trip_id uuid;
  v_uid     uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'not authenticated';
  end if;

  insert into public.trips (user_id, name, date_from, date_to)
    values (v_uid, p_name, p_date_from, p_date_to)
    returning id into v_trip_id;

  insert into public.trip_items (trip_id, item_id, quantity, sort_order)
    select v_trip_id, ti.item_id, ti.quantity, row_number() over (order by i.name) - 1
      from public.template_items ti
      join public.templates t on t.id = ti.template_id and t.user_id = v_uid
      join public.items i     on i.id = ti.item_id and i.archived_at is null
     where ti.template_id = p_template_id;

  return v_trip_id;
end
$$;

-- Create a trip seeded by duplicating another trip
create or replace function public.create_trip_from_trip(
  p_source_trip_id uuid,
  p_name           text,
  p_date_from      date,
  p_date_to        date
) returns uuid
language plpgsql
security invoker
as $$
declare
  v_trip_id uuid;
  v_uid     uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'not authenticated';
  end if;

  insert into public.trips (user_id, name, date_from, date_to)
    values (v_uid, p_name, p_date_from, p_date_to)
    returning id into v_trip_id;

  insert into public.trip_items (trip_id, item_id, quantity, note, sort_order)
    select v_trip_id, ti.item_id, ti.quantity, ti.note, ti.sort_order
      from public.trip_items ti
      join public.trips src on src.id = ti.trip_id and src.user_id = v_uid
     where ti.trip_id = p_source_trip_id;

  return v_trip_id;
end
$$;

-- Save a trip's current item set as a new template
create or replace function public.save_trip_as_template(
  p_trip_id     uuid,
  p_name        text,
  p_description text
) returns uuid
language plpgsql
security invoker
as $$
declare
  v_template_id uuid;
  v_uid         uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'not authenticated';
  end if;

  insert into public.templates (user_id, name, description)
    values (v_uid, p_name, p_description)
    returning id into v_template_id;

  insert into public.template_items (template_id, item_id, quantity)
    select v_template_id, ti.item_id, ti.quantity
      from public.trip_items ti
      join public.trips t on t.id = ti.trip_id and t.user_id = v_uid
     where ti.trip_id = p_trip_id;

  return v_template_id;
end
$$;

-- Reset all packed flags on a trip
create or replace function public.reset_trip(
  p_trip_id uuid
) returns void
language plpgsql
security invoker
as $$
begin
  update public.trip_items
    set packed = false
    where trip_id = p_trip_id
      and exists (
        select 1 from public.trips t
        where t.id = p_trip_id and t.user_id = auth.uid()
      );
end
$$;
```

- [ ] **Step 2: Apply migration**

Run:
```bash
npx supabase db reset
```
Expected: all 5 migrations apply cleanly.

- [ ] **Step 3: Commit**

```bash
git add supabase/migrations/00005_trip_rpcs.sql
git commit -m "Add atomic RPCs for trip create/duplicate/save-as-template/reset"
```

---

## Task 3: Extend query keys

**Files:**
- Modify: `src/lib/query-keys.ts`

- [ ] **Step 1: Replace the file content**

Replace `src/lib/query-keys.ts` entirely with:

```ts
export const queryKeys = {
  categories: ["categories"] as const,
  items: ["items"] as const,
  templates: ["templates"] as const,
  template: (id: string) => ["templates", id] as const,
  trips: ["trips"] as const,
  trip: (id: string) => ["trips", id] as const,
  tripItems: (tripId: string) => ["trips", tripId, "items"] as const,
};
```

- [ ] **Step 2: Verify TypeScript**

Run:
```bash
npx tsc --noEmit
```
Expected: no errors. Existing `queryKeys.categories` and `queryKeys.items` callers continue to work.

- [ ] **Step 3: Commit**

```bash
git add src/lib/query-keys.ts
git commit -m "Extend query keys for templates, trips, and trip items"
```

---

## Task 4: Templates data layer (TDD)

**Files:**
- Create: `src/data/templates.ts`
- Create: `tests/unit/templates.test.ts`

- [ ] **Step 1: Write the failing test**

Create `tests/unit/templates.test.ts`:

```ts
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { createTestUser } from "../_helpers/supabase";
import { createCategory } from "@/data/categories";
import { createItem } from "@/data/items";
import {
  listTemplates,
  createTemplate,
  renameTemplate,
  archiveTemplate,
  listTemplateItems,
  setTemplateItem,
  removeTemplateItem,
} from "@/data/templates";

let ctx: Awaited<ReturnType<typeof createTestUser>>;
beforeEach(async () => { ctx = await createTestUser(); });
afterEach(async () => { await ctx.cleanup(); });

describe("templates data layer", () => {
  it("createTemplate persists and listTemplates returns it", async () => {
    const t = await createTemplate(ctx.client, { name: "Festival", description: null });
    expect(t.name).toBe("Festival");
    const list = await listTemplates(ctx.client);
    expect(list.map((x) => x.id)).toContain(t.id);
  });

  it("listTemplates excludes archived", async () => {
    const t = await createTemplate(ctx.client, { name: "Old", description: null });
    await archiveTemplate(ctx.client, t.id);
    const list = await listTemplates(ctx.client);
    expect(list).toHaveLength(0);
  });

  it("renameTemplate updates the name", async () => {
    const t = await createTemplate(ctx.client, { name: "Initial", description: null });
    const updated = await renameTemplate(ctx.client, t.id, "Renamed");
    expect(updated.name).toBe("Renamed");
  });

  it("setTemplateItem inserts and updates item quantity", async () => {
    const t = await createTemplate(ctx.client, { name: "T1", description: null });
    const cat = await createCategory(ctx.client, { name: "Cooking", sort_order: 0 });
    const item = await createItem(ctx.client, { name: "Stove", category_id: cat.id, default_quantity: 1, notes: null });

    await setTemplateItem(ctx.client, t.id, item.id, 2);
    let rows = await listTemplateItems(ctx.client, t.id);
    expect(rows).toHaveLength(1);
    expect(rows[0].quantity).toBe(2);
    expect(rows[0].item.name).toBe("Stove");

    await setTemplateItem(ctx.client, t.id, item.id, 5);
    rows = await listTemplateItems(ctx.client, t.id);
    expect(rows[0].quantity).toBe(5);
  });

  it("removeTemplateItem deletes the row", async () => {
    const t = await createTemplate(ctx.client, { name: "T", description: null });
    const cat = await createCategory(ctx.client, { name: "Cat", sort_order: 0 });
    const item = await createItem(ctx.client, { name: "Spoon", category_id: cat.id, default_quantity: 1, notes: null });
    await setTemplateItem(ctx.client, t.id, item.id, 1);
    await removeTemplateItem(ctx.client, t.id, item.id);
    const rows = await listTemplateItems(ctx.client, t.id);
    expect(rows).toEqual([]);
  });

  it("RLS prevents reading other users' templates", async () => {
    await createTemplate(ctx.client, { name: "Mine", description: null });
    const other = await createTestUser();
    try {
      const result = await listTemplates(other.client);
      expect(result).toEqual([]);
    } finally {
      await other.cleanup();
    }
  });
});
```

- [ ] **Step 2: Run test — expect FAIL**

Run:
```bash
npm test -- templates
```
Expected: module not found / not implemented.

- [ ] **Step 3: Implement the data layer**

Create `src/data/templates.ts`:

```ts
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Item } from "./items";

export interface Template {
  id: string;
  user_id: string;
  name: string;
  description: string | null;
  archived_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface TemplateItemRow {
  template_id: string;
  item_id: string;
  quantity: number;
  item: Item;
}

export async function listTemplates(client: SupabaseClient): Promise<Template[]> {
  const { data, error } = await client
    .from("templates")
    .select("*")
    .is("archived_at", null)
    .order("name");
  if (error) throw error;
  return (data ?? []) as Template[];
}

export async function createTemplate(
  client: SupabaseClient,
  input: { name: string; description: string | null }
): Promise<Template> {
  const { data: userData } = await client.auth.getUser();
  if (!userData.user) throw new Error("not authenticated");
  const { data, error } = await client
    .from("templates")
    .insert({ ...input, user_id: userData.user.id })
    .select("*")
    .single();
  if (error) throw error;
  return data as Template;
}

export async function renameTemplate(
  client: SupabaseClient,
  id: string,
  name: string
): Promise<Template> {
  const { data, error } = await client
    .from("templates")
    .update({ name })
    .eq("id", id)
    .select("*")
    .single();
  if (error) throw error;
  return data as Template;
}

export async function archiveTemplate(client: SupabaseClient, id: string): Promise<void> {
  const { error } = await client
    .from("templates")
    .update({ archived_at: new Date().toISOString() })
    .eq("id", id);
  if (error) throw error;
}

export async function listTemplateItems(
  client: SupabaseClient,
  templateId: string
): Promise<TemplateItemRow[]> {
  const { data, error } = await client
    .from("template_items")
    .select("template_id, item_id, quantity, item:items(*)")
    .eq("template_id", templateId);
  if (error) throw error;
  return (data ?? []) as unknown as TemplateItemRow[];
}

export async function setTemplateItem(
  client: SupabaseClient,
  templateId: string,
  itemId: string,
  quantity: number
): Promise<void> {
  const { error } = await client
    .from("template_items")
    .upsert(
      { template_id: templateId, item_id: itemId, quantity },
      { onConflict: "template_id,item_id" }
    );
  if (error) throw error;
}

export async function removeTemplateItem(
  client: SupabaseClient,
  templateId: string,
  itemId: string
): Promise<void> {
  const { error } = await client
    .from("template_items")
    .delete()
    .eq("template_id", templateId)
    .eq("item_id", itemId);
  if (error) throw error;
}
```

- [ ] **Step 4: Run test — expect PASS**

Run:
```bash
npm test -- templates
```
Expected: 6 tests pass.

- [ ] **Step 5: Commit**

```bash
git add src/data/templates.ts tests/unit/templates.test.ts
git commit -m "Add templates data layer with item membership and RLS tests"
```

---

## Task 5: Trips data layer (TDD)

**Files:**
- Create: `src/data/trips.ts`
- Create: `tests/unit/trips.test.ts`

- [ ] **Step 1: Write the failing test**

Create `tests/unit/trips.test.ts`:

```ts
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { createTestUser } from "../_helpers/supabase";
import { createCategory } from "@/data/categories";
import { createItem } from "@/data/items";
import {
  listTrips,
  getTrip,
  createTrip,
  updateTrip,
  archiveTrip,
  createTripFromTemplate,
  createTripFromTrip,
  saveTripAsTemplate,
  resetTrip,
} from "@/data/trips";
import { createTemplate, setTemplateItem, listTemplates } from "@/data/templates";

let ctx: Awaited<ReturnType<typeof createTestUser>>;
beforeEach(async () => { ctx = await createTestUser(); });
afterEach(async () => { await ctx.cleanup(); });

describe("trips data layer", () => {
  it("createTrip + listTrips + getTrip", async () => {
    const t = await createTrip(ctx.client, { name: "Weekend", date_from: null, date_to: null });
    expect(t.name).toBe("Weekend");
    const list = await listTrips(ctx.client);
    expect(list.map((x) => x.id)).toContain(t.id);
    const got = await getTrip(ctx.client, t.id);
    expect(got?.id).toBe(t.id);
  });

  it("listTrips excludes archived", async () => {
    const t = await createTrip(ctx.client, { name: "Old", date_from: null, date_to: null });
    await archiveTrip(ctx.client, t.id);
    const list = await listTrips(ctx.client);
    expect(list).toHaveLength(0);
  });

  it("updateTrip changes name and dates", async () => {
    const t = await createTrip(ctx.client, { name: "Plan", date_from: null, date_to: null });
    const updated = await updateTrip(ctx.client, t.id, {
      name: "Festival 2026",
      date_from: "2026-07-01",
      date_to: "2026-07-04",
    });
    expect(updated.name).toBe("Festival 2026");
    expect(updated.date_from).toBe("2026-07-01");
  });

  it("createTripFromTemplate copies template items into the new trip", async () => {
    const cat = await createCategory(ctx.client, { name: "Cook", sort_order: 0 });
    const item = await createItem(ctx.client, { name: "Pan", category_id: cat.id, default_quantity: 1, notes: null });
    const tpl = await createTemplate(ctx.client, { name: "Camping", description: null });
    await setTemplateItem(ctx.client, tpl.id, item.id, 2);

    const tripId = await createTripFromTemplate(ctx.client, tpl.id, "Mountain", null, null);
    const { data } = await ctx.client.from("trip_items").select("*").eq("trip_id", tripId);
    expect(data).toHaveLength(1);
    expect(data![0].quantity).toBe(2);
    expect(data![0].item_id).toBe(item.id);
  });

  it("createTripFromTrip duplicates trip items including notes", async () => {
    const cat = await createCategory(ctx.client, { name: "Misc", sort_order: 0 });
    const item = await createItem(ctx.client, { name: "Map", category_id: cat.id, default_quantity: 1, notes: null });
    const src = await createTrip(ctx.client, { name: "Original", date_from: null, date_to: null });
    await ctx.client.from("trip_items").insert({
      trip_id: src.id, item_id: item.id, quantity: 3, note: "topographic", sort_order: 0,
    });

    const dupId = await createTripFromTrip(ctx.client, src.id, "Copy", null, null);
    const { data } = await ctx.client.from("trip_items").select("*").eq("trip_id", dupId);
    expect(data).toHaveLength(1);
    expect(data![0].quantity).toBe(3);
    expect(data![0].note).toBe("topographic");
  });

  it("saveTripAsTemplate creates a template with current items", async () => {
    const cat = await createCategory(ctx.client, { name: "Cook", sort_order: 0 });
    const item = await createItem(ctx.client, { name: "Pot", category_id: cat.id, default_quantity: 1, notes: null });
    const trip = await createTrip(ctx.client, { name: "Spring", date_from: null, date_to: null });
    await ctx.client.from("trip_items").insert({
      trip_id: trip.id, item_id: item.id, quantity: 4, sort_order: 0,
    });

    const tplId = await saveTripAsTemplate(ctx.client, trip.id, "Spring kit", null);
    const tpls = await listTemplates(ctx.client);
    expect(tpls.find((t) => t.id === tplId)?.name).toBe("Spring kit");
    const { data } = await ctx.client.from("template_items").select("*").eq("template_id", tplId);
    expect(data![0].quantity).toBe(4);
  });

  it("resetTrip sets all packed flags to false", async () => {
    const cat = await createCategory(ctx.client, { name: "X", sort_order: 0 });
    const item = await createItem(ctx.client, { name: "Y", category_id: cat.id, default_quantity: 1, notes: null });
    const trip = await createTrip(ctx.client, { name: "T", date_from: null, date_to: null });
    await ctx.client.from("trip_items").insert({
      trip_id: trip.id, item_id: item.id, quantity: 1, packed: true, sort_order: 0,
    });

    await resetTrip(ctx.client, trip.id);
    const { data } = await ctx.client.from("trip_items").select("packed").eq("trip_id", trip.id);
    expect(data![0].packed).toBe(false);
  });
});
```

- [ ] **Step 2: Run test — expect FAIL**

Run:
```bash
npm test -- trips
```

- [ ] **Step 3: Implement `src/data/trips.ts`**

```ts
import type { SupabaseClient } from "@supabase/supabase-js";

export interface Trip {
  id: string;
  user_id: string;
  name: string;
  date_from: string | null;
  date_to: string | null;
  archived_at: string | null;
  created_at: string;
  updated_at: string;
}

export async function listTrips(client: SupabaseClient): Promise<Trip[]> {
  const { data, error } = await client
    .from("trips")
    .select("*")
    .is("archived_at", null)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return (data ?? []) as Trip[];
}

export async function getTrip(client: SupabaseClient, id: string): Promise<Trip | null> {
  const { data, error } = await client
    .from("trips")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  return (data as Trip | null) ?? null;
}

export async function createTrip(
  client: SupabaseClient,
  input: { name: string; date_from: string | null; date_to: string | null }
): Promise<Trip> {
  const { data: userData } = await client.auth.getUser();
  if (!userData.user) throw new Error("not authenticated");
  const { data, error } = await client
    .from("trips")
    .insert({ ...input, user_id: userData.user.id })
    .select("*")
    .single();
  if (error) throw error;
  return data as Trip;
}

export async function updateTrip(
  client: SupabaseClient,
  id: string,
  patch: Partial<Pick<Trip, "name" | "date_from" | "date_to">>
): Promise<Trip> {
  const { data, error } = await client
    .from("trips")
    .update(patch)
    .eq("id", id)
    .select("*")
    .single();
  if (error) throw error;
  return data as Trip;
}

export async function archiveTrip(client: SupabaseClient, id: string): Promise<void> {
  const { error } = await client
    .from("trips")
    .update({ archived_at: new Date().toISOString() })
    .eq("id", id);
  if (error) throw error;
}

export async function createTripFromTemplate(
  client: SupabaseClient,
  templateId: string,
  name: string,
  dateFrom: string | null,
  dateTo: string | null
): Promise<string> {
  const { data, error } = await client.rpc("create_trip_from_template", {
    p_template_id: templateId,
    p_name: name,
    p_date_from: dateFrom,
    p_date_to: dateTo,
  });
  if (error) throw error;
  return data as string;
}

export async function createTripFromTrip(
  client: SupabaseClient,
  sourceTripId: string,
  name: string,
  dateFrom: string | null,
  dateTo: string | null
): Promise<string> {
  const { data, error } = await client.rpc("create_trip_from_trip", {
    p_source_trip_id: sourceTripId,
    p_name: name,
    p_date_from: dateFrom,
    p_date_to: dateTo,
  });
  if (error) throw error;
  return data as string;
}

export async function saveTripAsTemplate(
  client: SupabaseClient,
  tripId: string,
  name: string,
  description: string | null
): Promise<string> {
  const { data, error } = await client.rpc("save_trip_as_template", {
    p_trip_id: tripId,
    p_name: name,
    p_description: description,
  });
  if (error) throw error;
  return data as string;
}

export async function resetTrip(client: SupabaseClient, tripId: string): Promise<void> {
  const { error } = await client.rpc("reset_trip", { p_trip_id: tripId });
  if (error) throw error;
}
```

- [ ] **Step 4: Run test — expect PASS**

Run:
```bash
npm test -- trips
```
Expected: 7 tests pass.

- [ ] **Step 5: Commit**

```bash
git add src/data/trips.ts tests/unit/trips.test.ts
git commit -m "Add trips data layer with RPC-backed multi-step ops"
```

---

## Task 6: Trip-items data layer (TDD)

**Files:**
- Create: `src/data/trip-items.ts`
- Create: `tests/unit/trip-items.test.ts`

- [ ] **Step 1: Write the failing test**

Create `tests/unit/trip-items.test.ts`:

```ts
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { createTestUser } from "../_helpers/supabase";
import { createCategory } from "@/data/categories";
import { createItem } from "@/data/items";
import { createTrip } from "@/data/trips";
import {
  listTripItems,
  addTripItem,
  updateTripItem,
  removeTripItem,
  setPacked,
} from "@/data/trip-items";

let ctx: Awaited<ReturnType<typeof createTestUser>>;
beforeEach(async () => { ctx = await createTestUser(); });
afterEach(async () => { await ctx.cleanup(); });

describe("trip-items data layer", () => {
  async function setupTripWithItem() {
    const cat = await createCategory(ctx.client, { name: "Cooking", sort_order: 0 });
    const item = await createItem(ctx.client, {
      name: "Pan", category_id: cat.id, default_quantity: 1, notes: null,
    });
    const trip = await createTrip(ctx.client, { name: "T", date_from: null, date_to: null });
    return { cat, item, trip };
  }

  it("addTripItem creates a row with item join", async () => {
    const { item, trip } = await setupTripWithItem();
    const row = await addTripItem(ctx.client, trip.id, item.id, 2);
    expect(row.quantity).toBe(2);
    expect(row.packed).toBe(false);
    expect(row.item.name).toBe("Pan");
  });

  it("listTripItems returns rows with joined item info", async () => {
    const { item, trip } = await setupTripWithItem();
    await addTripItem(ctx.client, trip.id, item.id, 1);
    const rows = await listTripItems(ctx.client, trip.id);
    expect(rows).toHaveLength(1);
    expect(rows[0].item.name).toBe("Pan");
    expect(rows[0].item.category_id).toBeDefined();
  });

  it("setPacked toggles the packed flag", async () => {
    const { item, trip } = await setupTripWithItem();
    const row = await addTripItem(ctx.client, trip.id, item.id, 1);
    await setPacked(ctx.client, row.id, true);
    const rows = await listTripItems(ctx.client, trip.id);
    expect(rows[0].packed).toBe(true);
  });

  it("updateTripItem patches quantity and note", async () => {
    const { item, trip } = await setupTripWithItem();
    const row = await addTripItem(ctx.client, trip.id, item.id, 1);
    await updateTripItem(ctx.client, row.id, { quantity: 3, note: "bring two" });
    const rows = await listTripItems(ctx.client, trip.id);
    expect(rows[0].quantity).toBe(3);
    expect(rows[0].note).toBe("bring two");
  });

  it("removeTripItem deletes the row", async () => {
    const { item, trip } = await setupTripWithItem();
    const row = await addTripItem(ctx.client, trip.id, item.id, 1);
    await removeTripItem(ctx.client, row.id);
    const rows = await listTripItems(ctx.client, trip.id);
    expect(rows).toEqual([]);
  });

  it("addTripItem twice for the same item rejects (unique constraint)", async () => {
    const { item, trip } = await setupTripWithItem();
    await addTripItem(ctx.client, trip.id, item.id, 1);
    await expect(addTripItem(ctx.client, trip.id, item.id, 1)).rejects.toThrow();
  });
});
```

- [ ] **Step 2: Run test — expect FAIL**

Run:
```bash
npm test -- trip-items
```

- [ ] **Step 3: Implement `src/data/trip-items.ts`**

```ts
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Item } from "./items";

export interface TripItemRow {
  id: string;
  trip_id: string;
  item_id: string;
  quantity: number;
  note: string | null;
  packed: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
  item: Item;
}

export async function listTripItems(
  client: SupabaseClient,
  tripId: string
): Promise<TripItemRow[]> {
  const { data, error } = await client
    .from("trip_items")
    .select("*, item:items(*)")
    .eq("trip_id", tripId)
    .order("sort_order");
  if (error) throw error;
  return (data ?? []) as unknown as TripItemRow[];
}

export async function addTripItem(
  client: SupabaseClient,
  tripId: string,
  itemId: string,
  quantity: number
): Promise<TripItemRow> {
  const { count } = await client
    .from("trip_items")
    .select("id", { count: "exact", head: true })
    .eq("trip_id", tripId);
  const sortOrder = count ?? 0;

  const { data, error } = await client
    .from("trip_items")
    .insert({ trip_id: tripId, item_id: itemId, quantity, sort_order: sortOrder })
    .select("*, item:items(*)")
    .single();
  if (error) throw error;
  return data as unknown as TripItemRow;
}

export async function updateTripItem(
  client: SupabaseClient,
  id: string,
  patch: Partial<Pick<TripItemRow, "quantity" | "note">>
): Promise<void> {
  const { error } = await client.from("trip_items").update(patch).eq("id", id);
  if (error) throw error;
}

export async function setPacked(
  client: SupabaseClient,
  id: string,
  packed: boolean
): Promise<void> {
  const { error } = await client.from("trip_items").update({ packed }).eq("id", id);
  if (error) throw error;
}

export async function removeTripItem(client: SupabaseClient, id: string): Promise<void> {
  const { error } = await client.from("trip_items").delete().eq("id", id);
  if (error) throw error;
}
```

- [ ] **Step 4: Run test — expect PASS**

Run:
```bash
npm test -- trip-items
```
Expected: 6 tests pass.

- [ ] **Step 5: Commit**

```bash
git add src/data/trip-items.ts tests/unit/trip-items.test.ts
git commit -m "Add trip-items data layer with joined item reads"
```

---

## Task 7: Header with sign-out

**Files:**
- Create: `src/components/Header.tsx`
- Modify: `src/app/layout.tsx`

- [ ] **Step 1: Create the Header**

Create `src/components/Header.tsx`:

```tsx
"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/browser";

export function Header() {
  const router = useRouter();
  async function signOut() {
    await createClient().auth.signOut();
    router.push("/login");
    router.refresh();
  }
  return (
    <header className="border-b border-zinc-200 bg-white">
      <nav className="max-w-2xl mx-auto px-6 py-3 flex items-center gap-4 text-sm">
        <Link href="/trips" className="font-medium">Trips</Link>
        <Link href="/templates">Templates</Link>
        <Link href="/library">Library</Link>
        <button onClick={signOut} className="ml-auto text-zinc-600 hover:text-zinc-900">
          Sign out
        </button>
      </nav>
    </header>
  );
}
```

- [ ] **Step 2: Mount Header in root layout**

Modify `src/app/layout.tsx`:

Replace the `<body>` content so it looks like:

```tsx
<body className={`${geistSans.variable} ${geistMono.variable} antialiased`}>
  <Providers>
    <Header />
    {children}
  </Providers>
</body>
```

Add to imports:
```tsx
import { Header } from "@/components/Header";
```

The Header is a client component but the layout stays server. The Header is rendered inside `<Providers>` so it can use TanStack Query if we ever wire that up; not required now but follows existing structure.

**Caveat:** The Header should not render on `/login`. Simplest approach: gate via the `usePathname()` hook inside the component. Update the Header:

```tsx
"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/browser";

export function Header() {
  const pathname = usePathname();
  const router = useRouter();
  if (pathname === "/login") return null;

  async function signOut() {
    await createClient().auth.signOut();
    router.push("/login");
    router.refresh();
  }
  return (
    <header className="border-b border-zinc-200 bg-white">
      <nav className="max-w-2xl mx-auto px-6 py-3 flex items-center gap-4 text-sm">
        <Link href="/trips" className="font-medium">Trips</Link>
        <Link href="/templates">Templates</Link>
        <Link href="/library">Library</Link>
        <button onClick={signOut} className="ml-auto text-zinc-600 hover:text-zinc-900">
          Sign out
        </button>
      </nav>
    </header>
  );
}
```

- [ ] **Step 3: TypeScript check**

Run:
```bash
npx tsc --noEmit
```
Expected: no errors.

- [ ] **Step 4: Commit**

```bash
git add src/components/Header.tsx src/app/layout.tsx
git commit -m "Add navigation header with sign-out"
```

---

## Task 8: Templates list page

**Files:**
- Create: `src/app/templates/page.tsx`, `src/app/templates/TemplateList.tsx`

- [ ] **Step 1: Create `TemplateList.tsx`**

Create `src/app/templates/TemplateList.tsx`:

```tsx
"use client";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/browser";
import { listTemplates, createTemplate, archiveTemplate } from "@/data/templates";
import { queryKeys } from "@/lib/query-keys";
import { Input } from "@/components/Input";
import { Button } from "@/components/Button";

export function TemplateList() {
  const supabase = createClient();
  const qc = useQueryClient();
  const [name, setName] = useState("");

  const { data = [] } = useQuery({
    queryKey: queryKeys.templates,
    queryFn: () => listTemplates(supabase),
  });

  const create = useMutation({
    mutationFn: (n: string) => createTemplate(supabase, { name: n, description: null }),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.templates }),
  });

  const archive = useMutation({
    mutationFn: (id: string) => archiveTemplate(supabase, id),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.templates }),
  });

  return (
    <section className="space-y-4">
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (!name.trim()) return;
          await create.mutateAsync(name.trim());
          setName("");
        }}
        className="flex gap-2"
      >
        <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="New template" />
        <Button type="submit" disabled={!name.trim() || create.isPending}>Add</Button>
      </form>
      <ul className="divide-y border rounded">
        {data.length === 0 && (
          <li className="px-3 py-2 text-zinc-500 text-sm">No templates yet</li>
        )}
        {data.map((t) => (
          <li key={t.id} className="flex items-center gap-2 px-3 py-2">
            <Link href={`/templates/${t.id}`} className="flex-1 hover:underline">
              {t.name}
            </Link>
            <button
              className="text-sm text-red-700"
              onClick={() => archive.mutate(t.id)}
            >
              Archive
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
```

- [ ] **Step 2: Create the page**

Create `src/app/templates/page.tsx`:

```tsx
import { TemplateList } from "./TemplateList";

export default function TemplatesPage() {
  return (
    <main className="max-w-2xl mx-auto p-6 space-y-8">
      <h1 className="text-3xl font-bold">Templates</h1>
      <TemplateList />
    </main>
  );
}
```

- [ ] **Step 3: TypeScript check**

```bash
npx tsc --noEmit
```

- [ ] **Step 4: Commit**

```bash
git add src/app/templates/page.tsx src/app/templates/TemplateList.tsx
git commit -m "Add templates list page"
```

---

## Task 9: Template editor

**Files:**
- Create: `src/app/templates/[id]/page.tsx`, `src/app/templates/[id]/TemplateEditor.tsx`

- [ ] **Step 1: Create `TemplateEditor.tsx`**

Create `src/app/templates/[id]/TemplateEditor.tsx`:

```tsx
"use client";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/browser";
import {
  listTemplateItems,
  setTemplateItem,
  removeTemplateItem,
  renameTemplate,
  listTemplates,
} from "@/data/templates";
import { listItems } from "@/data/items";
import { listCategories } from "@/data/categories";
import { queryKeys } from "@/lib/query-keys";
import { Input } from "@/components/Input";

export function TemplateEditor({ templateId }: { templateId: string }) {
  const supabase = createClient();
  const qc = useQueryClient();

  const { data: templates = [] } = useQuery({
    queryKey: queryKeys.templates,
    queryFn: () => listTemplates(supabase),
  });
  const template = templates.find((t) => t.id === templateId);

  const { data: rows = [] } = useQuery({
    queryKey: queryKeys.template(templateId),
    queryFn: () => listTemplateItems(supabase, templateId),
  });
  const { data: allItems = [] } = useQuery({
    queryKey: queryKeys.items,
    queryFn: () => listItems(supabase),
  });
  const { data: cats = [] } = useQuery({
    queryKey: queryKeys.categories,
    queryFn: () => listCategories(supabase),
  });

  const [search, setSearch] = useState("");

  const setItem = useMutation({
    mutationFn: (input: { itemId: string; quantity: number }) =>
      setTemplateItem(supabase, templateId, input.itemId, input.quantity),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.template(templateId) }),
  });
  const removeItem = useMutation({
    mutationFn: (itemId: string) => removeTemplateItem(supabase, templateId, itemId),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.template(templateId) }),
  });
  const rename = useMutation({
    mutationFn: (name: string) => renameTemplate(supabase, templateId, name),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.templates }),
  });

  const includedIds = useMemo(() => new Set(rows.map((r) => r.item_id)), [rows]);
  const term = search.trim().toLowerCase();

  const grouped = useMemo(() => {
    const filtered = term
      ? allItems.filter((i) => i.name.toLowerCase().includes(term))
      : allItems;
    const byCat = new Map<string, typeof allItems>();
    for (const it of filtered) {
      const arr = byCat.get(it.category_id) ?? [];
      arr.push(it);
      byCat.set(it.category_id, arr);
    }
    return cats.map((c) => ({ category: c, items: byCat.get(c.id) ?? [] }));
  }, [allItems, cats, term]);

  if (!template) {
    return <p className="text-zinc-500">Template not found.</p>;
  }

  return (
    <div className="space-y-6">
      <div>
        <Link href="/templates" className="text-sm text-zinc-600 hover:underline">
          ← Templates
        </Link>
      </div>
      <input
        defaultValue={template.name}
        onBlur={(e) => {
          const v = e.target.value.trim();
          if (v && v !== template.name) rename.mutate(v);
        }}
        className="text-2xl font-bold w-full border-b border-transparent focus:border-zinc-300 focus:outline-none"
      />
      <Input placeholder="Search library…" value={search} onChange={(e) => setSearch(e.target.value)} />
      <div className="space-y-4">
        {grouped.map(({ category, items }) => (
          <section key={category.id}>
            <h3 className="font-medium mb-1">{category.name}</h3>
            <ul className="divide-y border rounded">
              {items.length === 0 && (
                <li className="px-3 py-2 text-zinc-500 text-sm">No items</li>
              )}
              {items.map((it) => {
                const row = rows.find((r) => r.item_id === it.id);
                const included = includedIds.has(it.id);
                return (
                  <li key={it.id} className="flex items-center gap-2 px-3 py-2">
                    <input
                      type="checkbox"
                      checked={included}
                      onChange={(e) => {
                        if (e.target.checked) {
                          setItem.mutate({ itemId: it.id, quantity: it.default_quantity });
                        } else {
                          removeItem.mutate(it.id);
                        }
                      }}
                    />
                    <span className="flex-1">{it.name}</span>
                    {included && (
                      <input
                        type="number"
                        min={1}
                        defaultValue={row?.quantity ?? 1}
                        onBlur={(e) => {
                          const v = Number(e.target.value);
                          if (v >= 1 && row && v !== row.quantity) {
                            setItem.mutate({ itemId: it.id, quantity: v });
                          }
                        }}
                        className="w-16 border rounded px-2 py-1"
                      />
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Create the page**

Create `src/app/templates/[id]/page.tsx`:

```tsx
import { TemplateEditor } from "./TemplateEditor";

export default async function TemplateEditPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return (
    <main className="max-w-2xl mx-auto p-6 space-y-8">
      <TemplateEditor templateId={id} />
    </main>
  );
}
```

- [ ] **Step 3: TypeScript check**

```bash
npx tsc --noEmit
```

- [ ] **Step 4: Commit**

```bash
git add src/app/templates/[id]
git commit -m "Add template editor with item-pick UI and inline rename"
```

---

## Task 10: Trips list page

**Files:**
- Create: `src/app/trips/page.tsx`, `src/app/trips/TripList.tsx`

- [ ] **Step 1: Create `TripList.tsx`**

Create `src/app/trips/TripList.tsx`:

```tsx
"use client";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { createClient } from "@/lib/supabase/browser";
import { listTrips, archiveTrip } from "@/data/trips";
import { queryKeys } from "@/lib/query-keys";

function formatDates(from: string | null, to: string | null) {
  if (!from && !to) return "";
  if (from && to) return `${from} → ${to}`;
  return from ?? to ?? "";
}

export function TripList() {
  const supabase = createClient();
  const qc = useQueryClient();

  const { data = [] } = useQuery({
    queryKey: queryKeys.trips,
    queryFn: () => listTrips(supabase),
  });

  const archive = useMutation({
    mutationFn: (id: string) => archiveTrip(supabase, id),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.trips }),
  });

  return (
    <section className="space-y-4">
      <Link
        href="/trips/new"
        className="inline-block px-4 py-2 rounded bg-emerald-600 text-white hover:bg-emerald-700"
      >
        + New trip
      </Link>
      <ul className="divide-y border rounded">
        {data.length === 0 && (
          <li className="px-3 py-2 text-zinc-500 text-sm">No trips yet</li>
        )}
        {data.map((t) => (
          <li key={t.id} className="flex items-center gap-2 px-3 py-2">
            <Link href={`/trips/${t.id}`} className="flex-1 hover:underline">
              <div>{t.name}</div>
              <div className="text-xs text-zinc-500">{formatDates(t.date_from, t.date_to)}</div>
            </Link>
            <button
              className="text-sm text-red-700"
              onClick={() => archive.mutate(t.id)}
            >
              Archive
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
```

- [ ] **Step 2: Create the page**

Create `src/app/trips/page.tsx`:

```tsx
import { TripList } from "./TripList";

export default function TripsPage() {
  return (
    <main className="max-w-2xl mx-auto p-6 space-y-8">
      <h1 className="text-3xl font-bold">Trips</h1>
      <TripList />
    </main>
  );
}
```

- [ ] **Step 3: TypeScript check**

```bash
npx tsc --noEmit
```

- [ ] **Step 4: Commit**

```bash
git add src/app/trips/page.tsx src/app/trips/TripList.tsx
git commit -m "Add trips list page"
```

---

## Task 11: New trip flow

**Files:**
- Create: `src/app/trips/new/page.tsx`, `src/app/trips/new/NewTripFlow.tsx`

- [ ] **Step 1: Create `NewTripFlow.tsx`**

Create `src/app/trips/new/NewTripFlow.tsx`:

```tsx
"use client";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/browser";
import {
  createTrip,
  createTripFromTemplate,
  createTripFromTrip,
  listTrips,
} from "@/data/trips";
import { listTemplates } from "@/data/templates";
import { queryKeys } from "@/lib/query-keys";
import { Input } from "@/components/Input";
import { Button } from "@/components/Button";

type Source = "blank" | "template" | "trip";

export function NewTripFlow() {
  const supabase = createClient();
  const router = useRouter();
  const [source, setSource] = useState<Source>("blank");
  const [sourceId, setSourceId] = useState("");
  const [name, setName] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");

  const { data: templates = [] } = useQuery({
    queryKey: queryKeys.templates,
    queryFn: () => listTemplates(supabase),
  });
  const { data: trips = [] } = useQuery({
    queryKey: queryKeys.trips,
    queryFn: () => listTrips(supabase),
  });

  const create = useMutation({
    mutationFn: async () => {
      const from = dateFrom || null;
      const to = dateTo || null;
      if (source === "blank") {
        const t = await createTrip(supabase, { name, date_from: from, date_to: to });
        return t.id;
      }
      if (source === "template") {
        return createTripFromTemplate(supabase, sourceId, name, from, to);
      }
      return createTripFromTrip(supabase, sourceId, name, from, to);
    },
    onSuccess: (id) => router.push(`/trips/${id}`),
  });

  const sourceValid =
    source === "blank" ? true : sourceId.length > 0;
  const canSubmit = name.trim().length > 0 && sourceValid && !create.isPending;

  return (
    <form
      onSubmit={(e) => { e.preventDefault(); if (canSubmit) create.mutate(); }}
      className="space-y-4"
    >
      <div className="space-y-2">
        <label className="block text-sm font-medium">Start from</label>
        <div className="flex gap-2">
          {(["blank", "template", "trip"] as const).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => { setSource(s); setSourceId(""); }}
              className={`px-3 py-1.5 rounded border ${
                source === s ? "bg-emerald-600 text-white border-emerald-600" : "border-zinc-300"
              }`}
            >
              {s === "blank" ? "Blank" : s === "template" ? "Template" : "Past trip"}
            </button>
          ))}
        </div>
      </div>

      {source === "template" && (
        <select
          className="w-full border rounded px-3 py-2"
          value={sourceId}
          onChange={(e) => setSourceId(e.target.value)}
        >
          <option value="">Pick a template…</option>
          {templates.map((t) => (
            <option key={t.id} value={t.id}>{t.name}</option>
          ))}
        </select>
      )}
      {source === "trip" && (
        <select
          className="w-full border rounded px-3 py-2"
          value={sourceId}
          onChange={(e) => setSourceId(e.target.value)}
        >
          <option value="">Pick a trip…</option>
          {trips.map((t) => (
            <option key={t.id} value={t.id}>{t.name}</option>
          ))}
        </select>
      )}

      <Input placeholder="Trip name" value={name} onChange={(e) => setName(e.target.value)} />
      <div className="flex gap-2">
        <Input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
        <Input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
      </div>
      <Button type="submit" disabled={!canSubmit}>Create trip</Button>
    </form>
  );
}
```

- [ ] **Step 2: Create the page**

Create `src/app/trips/new/page.tsx`:

```tsx
import { NewTripFlow } from "./NewTripFlow";

export default function NewTripPage() {
  return (
    <main className="max-w-2xl mx-auto p-6 space-y-8">
      <h1 className="text-3xl font-bold">New trip</h1>
      <NewTripFlow />
    </main>
  );
}
```

- [ ] **Step 3: TypeScript check**

```bash
npx tsc --noEmit
```

- [ ] **Step 4: Commit**

```bash
git add src/app/trips/new
git commit -m "Add new-trip flow with blank/template/duplicate sources"
```

---

## Task 12: Packing view (trip detail)

**Files:**
- Create: `src/app/trips/[id]/page.tsx`, `PackingView.tsx`, `TripItemRow.tsx`, `ProgressBar.tsx`

- [ ] **Step 1: Create `ProgressBar.tsx`**

Create `src/app/trips/[id]/ProgressBar.tsx`:

```tsx
export function ProgressBar({ packed, total }: { packed: number; total: number }) {
  const pct = total === 0 ? 0 : Math.round((packed / total) * 100);
  return (
    <div className="space-y-1">
      <div className="text-sm text-zinc-600">{packed} / {total} packed ({pct}%)</div>
      <div className="h-2 w-full bg-zinc-200 rounded">
        <div
          className="h-2 bg-emerald-600 rounded transition-all"
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Create `TripItemRow.tsx`**

Create `src/app/trips/[id]/TripItemRow.tsx`:

```tsx
"use client";
import { useState } from "react";
import type { TripItemRow as Row } from "@/data/trip-items";

interface Props {
  row: Row;
  onTogglePacked: (packed: boolean) => void;
  onUpdate: (patch: { quantity?: number; note?: string | null }) => void;
  onRemove: () => void;
}

export function TripItemRow({ row, onTogglePacked, onUpdate, onRemove }: Props) {
  const [showNote, setShowNote] = useState(!!row.note);
  return (
    <li className="px-3 py-2 space-y-1">
      <div className="flex items-center gap-2">
        <input
          type="checkbox"
          checked={row.packed}
          onChange={(e) => onTogglePacked(e.target.checked)}
        />
        <span className={`flex-1 ${row.packed ? "line-through text-zinc-500" : ""}`}>
          {row.item.name}
        </span>
        <input
          type="number"
          min={1}
          defaultValue={row.quantity}
          onBlur={(e) => {
            const v = Number(e.target.value);
            if (v >= 1 && v !== row.quantity) onUpdate({ quantity: v });
          }}
          className="w-14 border rounded px-2 py-1"
        />
        <button
          onClick={() => setShowNote((v) => !v)}
          className="text-xs text-zinc-500 hover:text-zinc-800"
          title="Toggle note"
        >
          {row.note ? "📝" : "+"}
        </button>
        <button onClick={onRemove} className="text-sm text-red-700">×</button>
      </div>
      {showNote && (
        <input
          defaultValue={row.note ?? ""}
          placeholder="Note for this trip"
          onBlur={(e) => {
            const v = e.target.value.trim();
            const next = v.length === 0 ? null : v;
            if (next !== row.note) onUpdate({ note: next });
          }}
          className="w-full border rounded px-2 py-1 text-sm"
        />
      )}
    </li>
  );
}
```

- [ ] **Step 3: Create `PackingView.tsx`**

Create `src/app/trips/[id]/PackingView.tsx`:

```tsx
"use client";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/browser";
import {
  listTripItems,
  setPacked,
  updateTripItem,
  removeTripItem,
} from "@/data/trip-items";
import { listCategories } from "@/data/categories";
import { getTrip, resetTrip, saveTripAsTemplate, updateTrip } from "@/data/trips";
import { queryKeys } from "@/lib/query-keys";
import { ProgressBar } from "./ProgressBar";
import { TripItemRow } from "./TripItemRow";
import { AddItemInline } from "./AddItemInline";

export function PackingView({ tripId }: { tripId: string }) {
  const supabase = createClient();
  const qc = useQueryClient();
  const router = useRouter();
  const [search, setSearch] = useState("");

  const { data: trip } = useQuery({
    queryKey: queryKeys.trip(tripId),
    queryFn: () => getTrip(supabase, tripId),
  });
  const { data: rows = [] } = useQuery({
    queryKey: queryKeys.tripItems(tripId),
    queryFn: () => listTripItems(supabase, tripId),
  });
  const { data: cats = [] } = useQuery({
    queryKey: queryKeys.categories,
    queryFn: () => listCategories(supabase),
  });

  const togglePacked = useMutation({
    mutationFn: ({ id, packed }: { id: string; packed: boolean }) => setPacked(supabase, id, packed),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.tripItems(tripId) }),
  });
  const update = useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: { quantity?: number; note?: string | null } }) =>
      updateTripItem(supabase, id, patch),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.tripItems(tripId) }),
  });
  const remove = useMutation({
    mutationFn: (id: string) => removeTripItem(supabase, id),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.tripItems(tripId) }),
  });
  const reset = useMutation({
    mutationFn: () => resetTrip(supabase, tripId),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.tripItems(tripId) }),
  });
  const saveAs = useMutation({
    mutationFn: (name: string) => saveTripAsTemplate(supabase, tripId, name, null),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.templates }),
  });
  const renameTrip = useMutation({
    mutationFn: (name: string) => updateTrip(supabase, tripId, { name }),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.trip(tripId) }),
  });

  const packed = rows.filter((r) => r.packed).length;
  const term = search.trim().toLowerCase();

  const grouped = useMemo(() => {
    const filtered = term
      ? rows.filter((r) => r.item.name.toLowerCase().includes(term))
      : rows;
    const byCat = new Map<string, typeof rows>();
    for (const r of filtered) {
      const arr = byCat.get(r.item.category_id) ?? [];
      arr.push(r);
      byCat.set(r.item.category_id, arr);
    }
    return cats
      .map((c) => ({ category: c, rows: byCat.get(c.id) ?? [] }))
      .filter((g) => g.rows.length > 0);
  }, [rows, cats, term]);

  if (!trip) return <p className="text-zinc-500">Loading…</p>;

  return (
    <div className="space-y-6">
      <div>
        <Link href="/trips" className="text-sm text-zinc-600 hover:underline">← Trips</Link>
      </div>
      <input
        defaultValue={trip.name}
        onBlur={(e) => {
          const v = e.target.value.trim();
          if (v && v !== trip.name) renameTrip.mutate(v);
        }}
        className="text-2xl font-bold w-full border-b border-transparent focus:border-zinc-300 focus:outline-none"
      />
      <ProgressBar packed={packed} total={rows.length} />
      <div className="flex gap-2">
        <button
          onClick={() => reset.mutate()}
          className="text-sm px-3 py-1.5 border rounded"
        >
          Reset (uncheck all)
        </button>
        <button
          onClick={() => {
            const name = window.prompt("Template name", `${trip.name} template`);
            if (name) saveAs.mutate(name);
          }}
          className="text-sm px-3 py-1.5 border rounded"
        >
          Save as template
        </button>
      </div>
      <input
        placeholder="Search items…"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        className="w-full border rounded px-3 py-2"
      />
      <AddItemInline tripId={tripId} />
      <div className="space-y-4">
        {grouped.map(({ category, rows: groupRows }) => (
          <section key={category.id}>
            <h3 className="font-medium mb-1">{category.name}</h3>
            <ul className="divide-y border rounded">
              {groupRows.map((r) => (
                <TripItemRow
                  key={r.id}
                  row={r}
                  onTogglePacked={(packed) => togglePacked.mutate({ id: r.id, packed })}
                  onUpdate={(patch) => update.mutate({ id: r.id, patch })}
                  onRemove={() => remove.mutate(r.id)}
                />
              ))}
            </ul>
          </section>
        ))}
        {grouped.length === 0 && (
          <p className="text-zinc-500 text-sm">No items yet — add one below.</p>
        )}
      </div>
    </div>
  );
}
```

- [ ] **Step 4: Create `src/app/trips/[id]/page.tsx`**

```tsx
import { PackingView } from "./PackingView";

export default async function TripDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return (
    <main className="max-w-2xl mx-auto p-6 space-y-8">
      <PackingView tripId={id} />
    </main>
  );
}
```

(Note: `AddItemInline` is referenced; it lands in Task 13. Until then, the page won't compile. That's why the next task immediately follows.)

- [ ] **Step 5: Defer test/TS check until Task 13 lands**

Skip running TS here; the next task creates the missing component. Don't commit a half-broken state.

- [ ] **Step 6: Stage but don't commit yet**

Just keep the files. Move on.

---

## Task 13: Add-item-inline + commit Task 12 + 13 together

**Files:**
- Create: `src/app/trips/[id]/AddItemInline.tsx`

- [ ] **Step 1: Create `AddItemInline.tsx`**

Create `src/app/trips/[id]/AddItemInline.tsx`:

```tsx
"use client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { createClient } from "@/lib/supabase/browser";
import { listCategories } from "@/data/categories";
import { listItems, createItem } from "@/data/items";
import { addTripItem } from "@/data/trip-items";
import { queryKeys } from "@/lib/query-keys";
import { Input } from "@/components/Input";
import { Button } from "@/components/Button";

export function AddItemInline({ tripId }: { tripId: string }) {
  const supabase = createClient();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [categoryId, setCategoryId] = useState("");

  const { data: cats = [] } = useQuery({
    queryKey: queryKeys.categories,
    queryFn: () => listCategories(supabase),
  });
  const { data: items = [] } = useQuery({
    queryKey: queryKeys.items,
    queryFn: () => listItems(supabase),
  });

  const add = useMutation({
    mutationFn: async () => {
      let itemId: string;
      const existing = items.find((i) => i.name.toLowerCase() === name.trim().toLowerCase());
      if (existing) {
        itemId = existing.id;
      } else {
        const cat = categoryId || cats[0]?.id;
        if (!cat) throw new Error("create a category first");
        const created = await createItem(supabase, {
          name: name.trim(),
          category_id: cat,
          default_quantity: 1,
          notes: null,
        });
        itemId = created.id;
      }
      await addTripItem(supabase, tripId, itemId, 1);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.tripItems(tripId) });
      qc.invalidateQueries({ queryKey: queryKeys.items });
      setName("");
      setOpen(false);
    },
  });

  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        className="text-sm text-emerald-700 hover:underline"
      >
        + Add item
      </button>
    );
  }

  return (
    <form
      onSubmit={(e) => { e.preventDefault(); if (name.trim()) add.mutate(); }}
      className="flex gap-2 items-center"
    >
      <Input placeholder="Item name" value={name} onChange={(e) => setName(e.target.value)} />
      <select
        className="border rounded px-2 py-2"
        value={categoryId}
        onChange={(e) => setCategoryId(e.target.value)}
      >
        <option value="">Category…</option>
        {cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
      </select>
      <Button type="submit" disabled={!name.trim() || add.isPending}>Add</Button>
      <button type="button" onClick={() => setOpen(false)} className="text-sm">Cancel</button>
    </form>
  );
}
```

- [ ] **Step 2: TypeScript check**

```bash
npx tsc --noEmit
```
Expected: no errors.

- [ ] **Step 3: Run all tests**

```bash
npm test
```
Expected: all unit + component tests pass (data-layer tests added in Tasks 4–6 plus everything from Plan 1).

- [ ] **Step 4: Commit Tasks 12+13 together**

```bash
git add src/app/trips/\[id\]
git commit -m "Add packing view with progress, reset, save-as-template, and inline add"
```

---

## Task 14: Component test for PackingView add/toggle behavior

**Files:**
- Create: `tests/component/PackingView.test.tsx`

This focuses on the UI interaction logic via dependency injection rather than mocking Supabase. We don't need to test the data layer here — that's already covered in Tasks 4–6.

- [ ] **Step 1: Refactor `TripItemRow` to be testable in isolation (already is)**

The component is already pure (props-only). Just write the test against it.

- [ ] **Step 2: Write the test**

Create `tests/component/PackingView.test.tsx`:

```tsx
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, it, expect, vi } from "vitest";
import { TripItemRow } from "@/app/trips/[id]/TripItemRow";

const baseRow = {
  id: "row-1",
  trip_id: "trip-1",
  item_id: "item-1",
  quantity: 1,
  note: null,
  packed: false,
  sort_order: 0,
  created_at: "",
  updated_at: "",
  item: {
    id: "item-1",
    user_id: "u",
    category_id: "c",
    name: "Stove",
    default_quantity: 1,
    notes: null,
    archived_at: null,
    created_at: "",
    updated_at: "",
  },
};

describe("TripItemRow", () => {
  it("toggling the checkbox calls onTogglePacked with new state", async () => {
    const onTogglePacked = vi.fn();
    render(
      <TripItemRow
        row={baseRow}
        onTogglePacked={onTogglePacked}
        onUpdate={() => {}}
        onRemove={() => {}}
      />
    );
    await userEvent.click(screen.getByRole("checkbox"));
    expect(onTogglePacked).toHaveBeenCalledWith(true);
  });

  it("changing quantity on blur calls onUpdate", async () => {
    const onUpdate = vi.fn();
    render(
      <TripItemRow
        row={baseRow}
        onTogglePacked={() => {}}
        onUpdate={onUpdate}
        onRemove={() => {}}
      />
    );
    const input = screen.getByDisplayValue("1");
    await userEvent.clear(input);
    await userEvent.type(input, "3");
    await userEvent.tab();
    expect(onUpdate).toHaveBeenCalledWith({ quantity: 3 });
  });

  it("packed item has line-through styling", () => {
    render(
      <TripItemRow
        row={{ ...baseRow, packed: true }}
        onTogglePacked={() => {}}
        onUpdate={() => {}}
        onRemove={() => {}}
      />
    );
    const label = screen.getByText("Stove");
    expect(label.className).toContain("line-through");
  });

  it("clicking remove fires onRemove", async () => {
    const onRemove = vi.fn();
    render(
      <TripItemRow
        row={baseRow}
        onTogglePacked={() => {}}
        onUpdate={() => {}}
        onRemove={onRemove}
      />
    );
    await userEvent.click(screen.getByRole("button", { name: "×" }));
    expect(onRemove).toHaveBeenCalled();
  });
});
```

- [ ] **Step 3: Run test**

```bash
npm test -- PackingView
```
Expected: 4 tests pass.

- [ ] **Step 4: Commit**

```bash
git add tests/component/PackingView.test.tsx
git commit -m "Add component tests for TripItemRow interactions"
```

---

## Task 15: E2E test — full trip flow

**Files:**
- Create: `tests/e2e/trip-flow.spec.ts`

Reuses the cookie-injection pattern from `tests/e2e/library.spec.ts`. Walks through: login → seed library → create template → create trip from template → check off items → reset → save as template.

- [ ] **Step 1: Write the test**

Create `tests/e2e/trip-flow.spec.ts`:

```ts
import { test, expect } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const ALLOWED = process.env.ALLOWED_EMAIL!;
const PASSWORD = "test-password-123";

async function ensureAllowedUser() {
  const admin = createClient(SUPABASE_URL, SERVICE, { auth: { persistSession: false } });
  const list = await admin.auth.admin.listUsers();
  const existing = list.data.users.find((u) => u.email?.toLowerCase() === ALLOWED.toLowerCase());
  if (!existing) {
    await admin.auth.admin.createUser({ email: ALLOWED, password: PASSWORD, email_confirm: true });
  } else {
    await admin.auth.admin.updateUserById(existing.id, { password: PASSWORD });
  }
}

async function cleanupAllowedUserData() {
  const admin = createClient(SUPABASE_URL, SERVICE, { auth: { persistSession: false } });
  const list = await admin.auth.admin.listUsers();
  const u = list.data.users.find((x) => x.email?.toLowerCase() === ALLOWED.toLowerCase());
  if (u) {
    await admin.from("trip_items").delete().eq("trip_id", "00000000-0000-0000-0000-000000000000"); // no-op safety
    await admin.from("trips").delete().eq("user_id", u.id);
    await admin.from("template_items").delete().neq("template_id", "00000000-0000-0000-0000-000000000000");
    await admin.from("templates").delete().eq("user_id", u.id);
    await admin.from("items").delete().eq("user_id", u.id);
    await admin.from("categories").delete().eq("user_id", u.id);
  }
}

async function injectAuthCookie(page: import("@playwright/test").Page) {
  const res = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: { "Content-Type": "application/json", apikey: ANON, Authorization: `Bearer ${ANON}` },
    body: JSON.stringify({ email: ALLOWED, password: PASSWORD }),
  });
  if (!res.ok) throw new Error(`sign-in failed: ${res.status}`);
  const session = await res.json();
  const sessionPayload = {
    access_token: session.access_token,
    refresh_token: session.refresh_token,
    expires_in: session.expires_in,
    expires_at: session.expires_at,
    token_type: session.token_type,
    user: session.user,
  };
  const json = JSON.stringify(sessionPayload);
  const b64 = Buffer.from(json, "utf8").toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  const cookieValue = `base64-${b64}`;
  const ref = new URL(SUPABASE_URL).hostname.split(".")[0];
  await page.context().addCookies([{
    name: `sb-${ref}-auth-token`,
    value: cookieValue,
    domain: "localhost",
    path: "/",
    sameSite: "Lax",
  }]);
}

test.beforeAll(async () => {
  await ensureAllowedUser();
  await cleanupAllowedUserData();
});
test.afterAll(async () => {
  await cleanupAllowedUserData();
});

test("trip flow: create from template, check off, reset, save as template", async ({ page }) => {
  await page.goto("/login");
  await injectAuthCookie(page);

  // Seed library directly via API (faster than UI clicks)
  const supa = createClient(SUPABASE_URL, ANON, { auth: { persistSession: false } });
  await supa.auth.signInWithPassword({ email: ALLOWED, password: PASSWORD });
  const { data: cat } = await supa.from("categories")
    .insert({ name: "Cooking", sort_order: 0, user_id: (await supa.auth.getUser()).data.user!.id })
    .select("*").single();
  await supa.from("items").insert({
    name: "Stove", category_id: cat!.id, default_quantity: 1, user_id: (await supa.auth.getUser()).data.user!.id,
  });
  await supa.from("items").insert({
    name: "Pan", category_id: cat!.id, default_quantity: 1, user_id: (await supa.auth.getUser()).data.user!.id,
  });

  // Create a template via UI
  await page.goto("/templates");
  await expect(page.getByRole("heading", { name: "Templates" })).toBeVisible();
  await page.getByPlaceholder("New template").fill("Camping kit");
  await page.getByRole("button", { name: "Add" }).click();
  await page.getByRole("link", { name: "Camping kit" }).click();

  // Wait for editor and tick both items
  await expect(page.getByRole("heading", { name: "Cooking" })).toBeVisible();
  const checkboxes = page.getByRole("checkbox");
  await checkboxes.nth(0).check();
  await checkboxes.nth(1).check();

  // Create a trip from the template
  await page.goto("/trips/new");
  await page.getByRole("button", { name: "Template" }).click();
  await page.locator("select").selectOption({ label: "Camping kit" });
  await page.getByPlaceholder("Trip name").fill("Mountain weekend");
  await page.getByRole("button", { name: "Create trip" }).click();

  // Packing view loads, has 2 unpacked items
  await expect(page.getByDisplayValue("Mountain weekend")).toBeVisible();
  await expect(page.getByText(/0 \/ 2 packed/)).toBeVisible();

  // Check off both
  await page.getByRole("checkbox").nth(0).check();
  await page.getByRole("checkbox").nth(1).check();
  await expect(page.getByText(/2 \/ 2 packed/)).toBeVisible();

  // Reset
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Reset (uncheck all)" }).click();
  await expect(page.getByText(/0 \/ 2 packed/)).toBeVisible();

  // Save as template
  page.once("dialog", async (d) => { await d.accept("Mountain kit"); });
  await page.getByRole("button", { name: "Save as template" }).click();

  await page.goto("/templates");
  await expect(page.getByRole("link", { name: "Mountain kit" })).toBeVisible();
});
```

- [ ] **Step 2: Run E2E**

```bash
npm run test:e2e
```
Expected: both E2E specs (library + trip-flow) pass.

If a locator fails because of a duplicate element, scope it the way `tests/e2e/library.spec.ts` does (filter `<li>` by content, scope to a specific `<form>`, etc.).

- [ ] **Step 3: Commit**

```bash
git add tests/e2e/trip-flow.spec.ts
git commit -m "Add E2E test for full trip flow (template → trip → reset → save)"
```

---

## Task 16: Final verification

- [ ] **Step 1: Run all tests**

```bash
npm test && npm run test:e2e
```
Expected: all green.

- [ ] **Step 2: Type-check + lint**

```bash
npx tsc --noEmit
npm run lint
```
Expected: clean.

- [ ] **Step 3: Manual run-through**

- Sign in (magic link via Mailpit at http://127.0.0.1:54324).
- `/library` — confirm items still load and Header is present.
- `/templates` — create one, open editor, tick items, set quantities.
- `/trips` — create new from template, check off items, reset, save as new template.
- Sign out from Header — should land on `/login`.

- [ ] **Step 4: Final commit**

```bash
git commit --allow-empty -m "Plan 2 (Templates, Trips & Packing View) complete"
```

---

## Out of scope (deferred to Plan 3)

- PWA manifest + service worker
- IndexedDB-backed TanStack Query persister
- Offline mutation outbox + replay
- Background sync
- Drag-to-reorder for categories and trip items (UX nicety; data layer already supports `sort_order`)
