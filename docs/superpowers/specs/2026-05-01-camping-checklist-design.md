# Camping Checklist — Design

**Date:** 2026-05-01
**Status:** Draft (pending user review)

## 1. Goal

A personal, single-user web app to manage reusable packing checklists for different kinds of trips (camping, festivals, etc.). Items are categorized and reusable across lists. Trips can be created from templates or by duplicating a previous trip, and new items can be added inline while editing a list. Mobile-first PWA with offline support and sync across phone and desktop.

## 2. Non-goals

- Multi-user / sharing / collaboration
- Public sign-ups
- Inventory tracking (condition, location, ownership)
- Conflict-resolution UI for concurrent edits

## 3. Stack

- **Next.js 15** (App Router, TypeScript) — UI and API routes in one app
- **Supabase** — Postgres + Auth (magic-link email login)
- **TanStack Query** with IndexedDB persister for client cache and offline reads
- **PWA** — service worker (app-shell precache) + web app manifest
- **Vercel** for deployment
- **Vitest** + **React Testing Library** for unit/component tests
- **Playwright** for end-to-end tests
- **Supabase local dev (Docker)** for integration tests with real Postgres + RLS

## 4. Data model

All tables include `user_id uuid references auth.users` and Row Level Security policies enforcing `user_id = auth.uid()` on all CRUD. All tables include `created_at`, `updated_at`. Soft-deletable tables include `archived_at` (nullable).

### Tables

- **`categories`** — `id`, `name`, `sort_order`, `archived_at`
- **`items`** — `id`, `name`, `category_id` (fk), `default_quantity` (int, default 1), `notes` (text, nullable), `archived_at`
- **`templates`** — `id`, `name`, `description` (nullable), `archived_at`
- **`template_items`** — `template_id` (fk), `item_id` (fk), `quantity` (int) — composite PK `(template_id, item_id)`
- **`trips`** — `id`, `name`, `date_from` (date, nullable), `date_to` (date, nullable), `archived_at`
- **`trip_items`** — `id`, `trip_id` (fk), `item_id` (fk), `quantity` (int), `note` (text, nullable), `packed` (bool, default false), `sort_order` (int)

### Notes on the model

- Items are the canonical entity. Renaming an item updates its label everywhere.
- Templates and trips reference items via join tables. Per-trip variation (quantity, note, packed state) lives on `trip_items`, not `items`.
- Soft-delete via `archived_at` keeps historical trips meaningful when an item or category is removed. Default queries filter `archived_at IS NULL`.
- Deleting (archiving) a category prompts the user to reassign its items to another category before archiving.

## 5. Screens

1. **Trips list (home)** — active and past trips, "New trip" CTA, navigation to Library and Templates.
2. **Trip detail / packing view** — items grouped by category; per-row checkbox, quantity badge, note; progress indicator (e.g., 12/27 packed); inline "+ add item" creates an item in the library and adds it to the trip in one step; "Save as template" and "Reset (uncheck all)" actions.
3. **New trip flow** — choose start point (blank / from template / duplicate trip) → name + optional dates → opens trip detail.
4. **Templates** — list, create, edit (pick items from library with quantities), delete (soft).
5. **Library** — items grouped by category with search; add/edit/archive items; manage categories (rename, reorder, archive-with-reassign).

## 6. Cross-cutting behaviors

- **Search** in library and trip detail (filter by item name).
- **Reassign-on-archive** for categories with non-archived items.
- **Soft-delete** for items, categories, templates, and trips. Archived items stay attached to past trips so history reads correctly. Archived items do not appear in the library/template/trip pickers.
- **Save trip as template** copies current `trip_items` (item_id + quantity) into a new template.
- **Reset trip** sets `packed = false` on all `trip_items` for the trip.

## 7. Offline & sync

- Service worker precaches the app shell (HTML/JS/CSS) for instant offline load.
- TanStack Query uses an IndexedDB-backed persister so the last-fetched data is available offline (read path).
- Mutations performed offline go into an **outbox** in IndexedDB (operation type, payload, client timestamp). A background sync replays the outbox FIFO when connectivity returns; on success, affected queries are invalidated and refetched.
- **Conflict policy:** last-write-wins. Single user with rare concurrent edits → no merge UI.
- Server is the source of truth. On reconnect, the outbox drains, then queries refetch.

## 8. Auth

- Supabase magic-link email login. One allowlisted email (env var) — any other email is rejected at the auth callback.
- Next.js middleware redirects unauthenticated requests to `/login`.
- Row Level Security on every table: `user_id = auth.uid()` for select/insert/update/delete.

## 9. Error handling

- **Network errors during mutations** → enqueue to outbox; toast only on persistent failure (e.g., 4xx response after sync replay).
- **Auth expiry / RLS violation** → redirect to `/login`.
- **Validation errors** (empty name, invalid quantity) → inline form errors; no submission.
- **Reassign-on-archive conflict** (no other category to reassign to) → block archive with explanatory message.

## 10. Testing strategy

- **Unit (Vitest):** query/mutation functions; outbox enqueue/replay; soft-delete filtering; reassign-on-archive logic.
- **Component (RTL):** trip-detail check-off interactions; inline add-item; category reassign dialog.
- **Integration (Vitest + Supabase local):** RLS policies enforce isolation; cascade behavior on archive.
- **E2E (Playwright):** create trip from template; check items off; add item inline; offline mutate → reconnect → verify sync; magic-link login.

## 11. Open questions

None at design time. Future considerations (out of scope for v1): export/import data, weather-aware suggestions, packing time estimates.
