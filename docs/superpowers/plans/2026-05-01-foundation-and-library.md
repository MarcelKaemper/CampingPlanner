# Foundation & Library Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Stand up the Next.js + Supabase foundation with magic-link auth and a working item library (categories + items, soft-delete, reassign-on-archive). At the end of this plan you can sign in and manage your packing-item library online.

**Architecture:** Single Next.js 15 App Router app, TypeScript, Tailwind CSS, TanStack Query for client-side data, Supabase (Postgres + Auth) accessed via `@supabase/ssr`. Row Level Security on every table scoped to `auth.uid()`. Magic-link login with a single allowlisted email. Local Supabase via Docker for development and integration tests.

**Tech Stack:** Next.js 15, React 19, TypeScript, Tailwind CSS, TanStack Query v5, `@supabase/ssr`, `@supabase/supabase-js`, Supabase CLI, Vitest, React Testing Library, Playwright.

**Spec:** `docs/superpowers/specs/2026-05-01-camping-checklist-design.md`

---

## File Structure

```
camping-checklist/
├── package.json
├── next.config.mjs
├── tsconfig.json
├── tailwind.config.ts
├── postcss.config.mjs
├── vitest.config.ts
├── vitest.setup.ts
├── playwright.config.ts
├── .env.local.example
├── .env.local                 # gitignored
├── middleware.ts              # auth gate
├── supabase/
│   ├── config.toml
│   └── migrations/
│       ├── 00001_schema.sql
│       └── 00002_rls.sql
├── src/
│   ├── app/
│   │   ├── layout.tsx
│   │   ├── page.tsx           # redirect → /library
│   │   ├── globals.css
│   │   ├── providers.tsx      # QueryClient + Supabase
│   │   ├── login/page.tsx
│   │   ├── auth/callback/route.ts
│   │   └── library/
│   │       ├── page.tsx
│   │       ├── CategoryList.tsx
│   │       ├── CategoryForm.tsx
│   │       ├── ReassignDialog.tsx
│   │       ├── ItemList.tsx
│   │       └── ItemForm.tsx
│   ├── lib/
│   │   ├── supabase/
│   │   │   ├── browser.ts
│   │   │   ├── server.ts
│   │   │   └── middleware.ts
│   │   └── query-keys.ts
│   ├── data/
│   │   ├── categories.ts
│   │   └── items.ts
│   └── components/
│       ├── Button.tsx
│       ├── Input.tsx
│       └── Dialog.tsx
└── tests/
    ├── unit/
    │   ├── categories.test.ts
    │   └── items.test.ts
    ├── component/
    │   ├── CategoryList.test.tsx
    │   └── ReassignDialog.test.tsx
    └── e2e/
        └── library.spec.ts
```

**Responsibilities:**
- `src/lib/supabase/*` — three thin Supabase client factories (browser, server, middleware) that read env vars and apply cookie handling.
- `src/data/*` — pure async functions over a passed-in Supabase client. All CRUD goes through here; never call Supabase from a component directly. Unit-tested against local Supabase.
- `src/app/library/*` — UI; uses TanStack Query hooks that wrap `src/data/*` functions.
- `src/components/*` — minimal Tailwind primitives. No design-system dependency.
- `tests/unit/*` — integration tests against local Supabase (real RLS, real Postgres) via the data layer.

---

## Task 1: Initialize Next.js project

**Files:**
- Create: `package.json`, `next.config.mjs`, `tsconfig.json`, `src/app/layout.tsx`, `src/app/page.tsx`, `src/app/globals.css`, `tailwind.config.ts`, `postcss.config.mjs`

- [ ] **Step 1: Scaffold Next.js**

Run:
```bash
npx create-next-app@latest . --typescript --tailwind --eslint --app --src-dir --import-alias "@/*" --no-turbopack --use-npm
```

When prompted "directory not empty," answer yes.

- [ ] **Step 2: Replace `src/app/page.tsx` with redirect**

```tsx
import { redirect } from "next/navigation";

export default function Home() {
  redirect("/library");
}
```

- [ ] **Step 3: Verify dev server boots**

Run:
```bash
npm run dev
```
Expected: server starts on :3000. Stop it (Ctrl+C). Visiting `/` will redirect to `/library` (which 404s for now — expected).

- [ ] **Step 4: Commit**

```bash
git add -A
git commit -m "Scaffold Next.js app with TypeScript and Tailwind"
```

---

## Task 2: Add testing tooling (Vitest + RTL + Playwright)

**Files:**
- Create: `vitest.config.ts`, `vitest.setup.ts`, `playwright.config.ts`
- Modify: `package.json` (add scripts)

- [ ] **Step 1: Install dev dependencies**

Run:
```bash
npm install -D vitest @vitejs/plugin-react jsdom @testing-library/react @testing-library/jest-dom @testing-library/user-event @playwright/test
npx playwright install --with-deps chromium
```

- [ ] **Step 2: Create `vitest.config.ts`**

```ts
import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import path from "node:path";

export default defineConfig({
  plugins: [react()],
  test: {
    environment: "jsdom",
    setupFiles: ["./vitest.setup.ts"],
    include: ["tests/unit/**/*.test.ts", "tests/component/**/*.test.tsx"],
    globals: true,
  },
  resolve: { alias: { "@": path.resolve(__dirname, "./src") } },
});
```

- [ ] **Step 3: Create `vitest.setup.ts`**

```ts
import "@testing-library/jest-dom/vitest";
```

- [ ] **Step 4: Create `playwright.config.ts`**

```ts
import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/e2e",
  timeout: 30_000,
  use: { baseURL: "http://localhost:3000" },
  webServer: {
    command: "npm run dev",
    url: "http://localhost:3000",
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
});
```

- [ ] **Step 5: Add scripts to `package.json`**

Add to `"scripts"`:
```json
"test": "vitest run",
"test:watch": "vitest",
"test:e2e": "playwright test"
```

- [ ] **Step 6: Sanity test**

Create `tests/unit/sanity.test.ts`:
```ts
import { describe, it, expect } from "vitest";
describe("sanity", () => { it("works", () => expect(1 + 1).toBe(2)); });
```

Run:
```bash
npm test
```
Expected: 1 passing test. Then delete the sanity file.

- [ ] **Step 7: Commit**

```bash
git add -A
git commit -m "Add Vitest, Testing Library, and Playwright"
```

---

## Task 3: Set up local Supabase

**Files:**
- Create: `supabase/config.toml` (auto-generated), `.env.local.example`, `.env.local`

- [ ] **Step 1: Install Supabase CLI**

Run (Windows / scoop or npm):
```bash
npm install -D supabase
```

- [ ] **Step 2: Initialize Supabase**

Run:
```bash
npx supabase init
```
Expected: creates `supabase/config.toml`. Answer "no" to VS Code/IntelliJ deno settings.

- [ ] **Step 3: Start local Supabase (requires Docker Desktop running)**

Run:
```bash
npx supabase start
```
Expected: prints `API URL`, `anon key`, `service_role key`. Copy these.

- [ ] **Step 4: Create `.env.local.example`**

```
NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321
NEXT_PUBLIC_SUPABASE_ANON_KEY=<from supabase start output>
SUPABASE_SERVICE_ROLE_KEY=<from supabase start output>
ALLOWED_EMAIL=you@example.com
```

- [ ] **Step 5: Create `.env.local`**

Copy `.env.local.example` to `.env.local` and fill with the actual values from `supabase start` and your real email.

- [ ] **Step 6: Commit**

```bash
git add supabase/ .env.local.example package.json package-lock.json
git commit -m "Initialize local Supabase development environment"
```

`.env.local` is already gitignored.

---

## Task 4: Database schema migration

**Files:**
- Create: `supabase/migrations/00001_schema.sql`

- [ ] **Step 1: Write the schema migration**

Create `supabase/migrations/00001_schema.sql`:

```sql
-- Categories
create table public.categories (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  name        text not null,
  sort_order  int not null default 0,
  archived_at timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index categories_user_id_idx on public.categories(user_id);

-- Items
create table public.items (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null references auth.users(id) on delete cascade,
  category_id       uuid not null references public.categories(id) on delete restrict,
  name              text not null,
  default_quantity  int not null default 1,
  notes             text,
  archived_at       timestamptz,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
create index items_user_id_idx on public.items(user_id);
create index items_category_id_idx on public.items(category_id);

-- updated_at trigger
create or replace function public.touch_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

create trigger categories_touch before update on public.categories
  for each row execute function public.touch_updated_at();
create trigger items_touch before update on public.items
  for each row execute function public.touch_updated_at();
```

- [ ] **Step 2: Apply the migration**

Run:
```bash
npx supabase db reset
```
Expected: resets local DB and applies the migration. No errors.

- [ ] **Step 3: Commit**

```bash
git add supabase/migrations/00001_schema.sql
git commit -m "Add categories and items schema"
```

---

## Task 5: Row Level Security policies

**Files:**
- Create: `supabase/migrations/00002_rls.sql`

- [ ] **Step 1: Write the RLS migration**

Create `supabase/migrations/00002_rls.sql`:

```sql
alter table public.categories enable row level security;
alter table public.items      enable row level security;

create policy "categories: owner can select" on public.categories
  for select using (user_id = auth.uid());
create policy "categories: owner can insert" on public.categories
  for insert with check (user_id = auth.uid());
create policy "categories: owner can update" on public.categories
  for update using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "categories: owner can delete" on public.categories
  for delete using (user_id = auth.uid());

create policy "items: owner can select" on public.items
  for select using (user_id = auth.uid());
create policy "items: owner can insert" on public.items
  for insert with check (user_id = auth.uid());
create policy "items: owner can update" on public.items
  for update using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "items: owner can delete" on public.items
  for delete using (user_id = auth.uid());
```

- [ ] **Step 2: Apply migration**

Run:
```bash
npx supabase db reset
```
Expected: both migrations apply cleanly.

- [ ] **Step 3: Commit**

```bash
git add supabase/migrations/00002_rls.sql
git commit -m "Enable RLS and per-user policies on categories and items"
```

---

## Task 6: Supabase client helpers

**Files:**
- Create: `src/lib/supabase/browser.ts`, `src/lib/supabase/server.ts`, `src/lib/supabase/middleware.ts`

- [ ] **Step 1: Install Supabase packages**

Run:
```bash
npm install @supabase/supabase-js @supabase/ssr
```

- [ ] **Step 2: Create `src/lib/supabase/browser.ts`**

```ts
import { createBrowserClient } from "@supabase/ssr";

export function createClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  );
}
```

- [ ] **Step 3: Create `src/lib/supabase/server.ts`**

```ts
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

export async function createClient() {
  const cookieStore = await cookies();
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => cookieStore.getAll(),
        setAll: (toSet) => {
          try {
            toSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options)
            );
          } catch {
            // called from a Server Component; safe to ignore
          }
        },
      },
    }
  );
}
```

- [ ] **Step 4: Create `src/lib/supabase/middleware.ts`**

```ts
import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (toSet) => {
          toSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          toSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  const { data: { user } } = await supabase.auth.getUser();
  return { response, user };
}
```

- [ ] **Step 5: Verify TypeScript compiles**

Run:
```bash
npx tsc --noEmit
```
Expected: no errors.

- [ ] **Step 6: Commit**

```bash
git add -A
git commit -m "Add Supabase browser/server/middleware client helpers"
```

---

## Task 7: Auth middleware (route protection)

**Files:**
- Create: `middleware.ts` (project root)

- [ ] **Step 1: Create `middleware.ts`**

```ts
import { NextResponse, type NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/middleware";

const PUBLIC_PATHS = ["/login", "/auth/callback"];

export async function middleware(request: NextRequest) {
  const { response, user } = await updateSession(request);
  const { pathname } = request.nextUrl;

  const isPublic = PUBLIC_PATHS.some((p) => pathname.startsWith(p));
  if (!user && !isPublic) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    return NextResponse.redirect(url);
  }
  if (user && pathname === "/login") {
    const url = request.nextUrl.clone();
    url.pathname = "/library";
    return NextResponse.redirect(url);
  }
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"],
};
```

- [ ] **Step 2: Smoke test**

Run:
```bash
npm run dev
```
Visit `http://localhost:3000/library` → expect redirect to `/login` (which 404s — fixed in next task). Stop dev.

- [ ] **Step 3: Commit**

```bash
git add middleware.ts
git commit -m "Add auth middleware redirecting unauthenticated traffic"
```

---

## Task 8: Login page + callback route + email allowlist

**Files:**
- Create: `src/app/login/page.tsx`, `src/app/auth/callback/route.ts`, `src/components/Button.tsx`, `src/components/Input.tsx`

- [ ] **Step 1: Create minimal UI primitives**

`src/components/Button.tsx`:
```tsx
import { ButtonHTMLAttributes } from "react";
export function Button(props: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      {...props}
      className={`px-4 py-2 rounded bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50 ${props.className ?? ""}`}
    />
  );
}
```

`src/components/Input.tsx`:
```tsx
import { InputHTMLAttributes } from "react";
export function Input(props: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      {...props}
      className={`px-3 py-2 border border-zinc-300 rounded w-full ${props.className ?? ""}`}
    />
  );
}
```

- [ ] **Step 2: Create login page `src/app/login/page.tsx`**

```tsx
"use client";
import { useState } from "react";
import { createClient } from "@/lib/supabase/browser";
import { Button } from "@/components/Button";
import { Input } from "@/components/Input";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<"idle" | "sent" | "error">("idle");
  const [error, setError] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const supabase = createClient();
    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: { emailRedirectTo: `${location.origin}/auth/callback` },
    });
    if (error) { setStatus("error"); setError(error.message); return; }
    setStatus("sent");
  }

  return (
    <main className="min-h-screen flex items-center justify-center p-6">
      <form onSubmit={submit} className="w-full max-w-sm space-y-4">
        <h1 className="text-2xl font-semibold">Sign in</h1>
        <Input
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@example.com"
        />
        <Button type="submit">Send magic link</Button>
        {status === "sent" && <p className="text-emerald-700">Check your inbox.</p>}
        {status === "error" && <p className="text-red-700">{error}</p>}
      </form>
    </main>
  );
}
```

- [ ] **Step 3: Create callback route `src/app/auth/callback/route.ts`**

```ts
import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  if (!code) return NextResponse.redirect(`${origin}/login?error=missing_code`);

  const supabase = await createClient();
  const { error, data } = await supabase.auth.exchangeCodeForSession(code);
  if (error) return NextResponse.redirect(`${origin}/login?error=${encodeURIComponent(error.message)}`);

  const allowed = process.env.ALLOWED_EMAIL?.toLowerCase();
  const email = data.user?.email?.toLowerCase();
  if (!allowed || email !== allowed) {
    await supabase.auth.signOut();
    return NextResponse.redirect(`${origin}/login?error=not_allowed`);
  }
  return NextResponse.redirect(`${origin}/library`);
}
```

- [ ] **Step 4: Manual verification**

Run `npm run dev`. Visit `/login`, submit your real email (the one in `ALLOWED_EMAIL`).

To read the magic link in local dev, open Inbucket: `http://127.0.0.1:54324`. Click the link in the email; you should land on `/library` (404 — expected, fixed in Task 12). Confirm middleware no longer redirects you.

Then test rejection: edit `ALLOWED_EMAIL` to a different address, sign in again with your real email, and confirm you're redirected back to `/login?error=not_allowed`. Restore `ALLOWED_EMAIL` after.

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "Add magic-link login with allowlisted email"
```

---

## Task 9: TanStack Query provider + query keys

**Files:**
- Create: `src/app/providers.tsx`, `src/lib/query-keys.ts`
- Modify: `src/app/layout.tsx`

- [ ] **Step 1: Install TanStack Query**

```bash
npm install @tanstack/react-query
```

- [ ] **Step 2: Create `src/lib/query-keys.ts`**

```ts
export const queryKeys = {
  categories: ["categories"] as const,
  items: ["items"] as const,
};
```

- [ ] **Step 3: Create `src/app/providers.tsx`**

```tsx
"use client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";

export function Providers({ children }: { children: ReactNode }) {
  const [client] = useState(
    () => new QueryClient({ defaultOptions: { queries: { staleTime: 30_000, retry: 1 } } })
  );
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
```

- [ ] **Step 4: Wrap root layout**

Edit `src/app/layout.tsx` body:

```tsx
import { Providers } from "./providers";
// ...keep existing imports/metadata...
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
```

- [ ] **Step 5: Verify TypeScript**

```bash
npx tsc --noEmit
```
Expected: no errors.

- [ ] **Step 6: Commit**

```bash
git add -A
git commit -m "Add TanStack Query provider"
```

---

## Task 10: Categories data layer (TDD)

**Files:**
- Create: `src/data/categories.ts`, `tests/unit/categories.test.ts`, `tests/_helpers/supabase.ts`

These are integration tests against local Supabase. Ensure `npx supabase start` is running.

- [ ] **Step 1: Create test helper `tests/_helpers/supabase.ts`**

```ts
import { createClient as createSupabase, type SupabaseClient } from "@supabase/supabase-js";

const URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "http://127.0.0.1:54321";
const ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY!;

export function adminClient(): SupabaseClient {
  return createSupabase(URL, SERVICE, { auth: { persistSession: false } });
}

export async function createTestUser(): Promise<{ client: SupabaseClient; userId: string; cleanup: () => Promise<void> }> {
  const admin = adminClient();
  const email = `test-${crypto.randomUUID()}@example.com`;
  const { data, error } = await admin.auth.admin.createUser({
    email, password: "password123", email_confirm: true,
  });
  if (error || !data.user) throw error ?? new Error("user creation failed");
  const userId = data.user.id;

  const client = createSupabase(URL, ANON, { auth: { persistSession: false } });
  const { error: signInErr } = await client.auth.signInWithPassword({ email, password: "password123" });
  if (signInErr) throw signInErr;

  return {
    client,
    userId,
    cleanup: async () => { await admin.auth.admin.deleteUser(userId); },
  };
}
```

Add `dotenv` so tests load `.env.local`:
```bash
npm install -D dotenv
```

Modify `vitest.config.ts` — add at top:
```ts
import "dotenv/config";
```

- [ ] **Step 2: Write failing test for `listCategories`**

Create `tests/unit/categories.test.ts`:

```ts
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { createTestUser } from "../_helpers/supabase";
import { listCategories, createCategory } from "@/data/categories";

let ctx: Awaited<ReturnType<typeof createTestUser>>;
beforeEach(async () => { ctx = await createTestUser(); });
afterEach(async () => { await ctx.cleanup(); });

describe("categories data layer", () => {
  it("listCategories returns empty for new user", async () => {
    const result = await listCategories(ctx.client);
    expect(result).toEqual([]);
  });

  it("createCategory persists and returns the row", async () => {
    const created = await createCategory(ctx.client, { name: "Cooking", sort_order: 0 });
    expect(created.name).toBe("Cooking");
    expect(created.id).toBeDefined();
  });

  it("listCategories excludes archived", async () => {
    const c = await createCategory(ctx.client, { name: "Old", sort_order: 0 });
    await ctx.client.from("categories").update({ archived_at: new Date().toISOString() }).eq("id", c.id);
    const result = await listCategories(ctx.client);
    expect(result).toHaveLength(0);
  });

  it("RLS prevents reading other users' categories", async () => {
    await createCategory(ctx.client, { name: "Mine", sort_order: 0 });
    const other = await createTestUser();
    try {
      const otherResults = await listCategories(other.client);
      expect(otherResults).toEqual([]);
    } finally { await other.cleanup(); }
  });
});
```

- [ ] **Step 3: Run test (expected to fail with "module not found")**

```bash
npm test -- categories
```
Expected: FAIL — `@/data/categories` not found.

- [ ] **Step 4: Implement `src/data/categories.ts`**

```ts
import type { SupabaseClient } from "@supabase/supabase-js";

export interface Category {
  id: string;
  user_id: string;
  name: string;
  sort_order: number;
  archived_at: string | null;
  created_at: string;
  updated_at: string;
}

export async function listCategories(client: SupabaseClient): Promise<Category[]> {
  const { data, error } = await client
    .from("categories")
    .select("*")
    .is("archived_at", null)
    .order("sort_order", { ascending: true });
  if (error) throw error;
  return (data ?? []) as Category[];
}

export async function createCategory(
  client: SupabaseClient,
  input: { name: string; sort_order: number }
): Promise<Category> {
  const { data: userData } = await client.auth.getUser();
  if (!userData.user) throw new Error("not authenticated");
  const { data, error } = await client
    .from("categories")
    .insert({ ...input, user_id: userData.user.id })
    .select("*")
    .single();
  if (error) throw error;
  return data as Category;
}

export async function renameCategory(
  client: SupabaseClient,
  id: string,
  name: string
): Promise<Category> {
  const { data, error } = await client
    .from("categories").update({ name }).eq("id", id).select("*").single();
  if (error) throw error;
  return data as Category;
}

export async function reorderCategories(
  client: SupabaseClient,
  ordered: { id: string; sort_order: number }[]
): Promise<void> {
  for (const { id, sort_order } of ordered) {
    const { error } = await client.from("categories").update({ sort_order }).eq("id", id);
    if (error) throw error;
  }
}

export async function archiveCategory(
  client: SupabaseClient,
  id: string,
  reassignToCategoryId: string
): Promise<void> {
  if (id === reassignToCategoryId) throw new Error("cannot reassign to self");
  const { error: reassignErr } = await client
    .from("items").update({ category_id: reassignToCategoryId })
    .eq("category_id", id).is("archived_at", null);
  if (reassignErr) throw reassignErr;
  const { error: archiveErr } = await client
    .from("categories").update({ archived_at: new Date().toISOString() }).eq("id", id);
  if (archiveErr) throw archiveErr;
}
```

- [ ] **Step 5: Run tests — expect pass**

```bash
npm test -- categories
```
Expected: 4 tests pass.

- [ ] **Step 6: Add archive test (TDD next behavior)**

Append to `tests/unit/categories.test.ts`:

```ts
import { archiveCategory } from "@/data/categories";
import { createItem, listItems } from "@/data/items"; // implemented in next task

it("archiveCategory reassigns items and sets archived_at", async () => {
  const oldCat = await createCategory(ctx.client, { name: "Old", sort_order: 0 });
  const newCat = await createCategory(ctx.client, { name: "New", sort_order: 1 });
  // create an item in oldCat — uses items data layer (Task 11). Skip if not yet implemented.
  // We'll re-enable this test in Task 11.
});
```

(This test stays as a placeholder — it will be fully implemented in Task 11 after the items data layer exists. Mark it with `it.skip(...)` for now.)

Change to:
```ts
it.skip("archiveCategory reassigns items and sets archived_at — completed in Task 11", () => {});
```

- [ ] **Step 7: Commit**

```bash
git add -A
git commit -m "Add categories data layer with RLS-tested CRUD"
```

---

## Task 11: Items data layer (TDD)

**Files:**
- Create: `src/data/items.ts`, `tests/unit/items.test.ts`
- Modify: `tests/unit/categories.test.ts` (un-skip the archive test)

- [ ] **Step 1: Write failing tests `tests/unit/items.test.ts`**

```ts
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { createTestUser } from "../_helpers/supabase";
import { createCategory } from "@/data/categories";
import { createItem, listItems, updateItem, archiveItem } from "@/data/items";

let ctx: Awaited<ReturnType<typeof createTestUser>>;
beforeEach(async () => { ctx = await createTestUser(); });
afterEach(async () => { await ctx.cleanup(); });

describe("items data layer", () => {
  it("createItem persists with category", async () => {
    const cat = await createCategory(ctx.client, { name: "Cooking", sort_order: 0 });
    const item = await createItem(ctx.client, {
      name: "Stove", category_id: cat.id, default_quantity: 1, notes: null,
    });
    expect(item.name).toBe("Stove");
    expect(item.category_id).toBe(cat.id);
  });

  it("listItems excludes archived", async () => {
    const cat = await createCategory(ctx.client, { name: "Cooking", sort_order: 0 });
    const a = await createItem(ctx.client, { name: "Pan", category_id: cat.id, default_quantity: 1, notes: null });
    await archiveItem(ctx.client, a.id);
    const items = await listItems(ctx.client);
    expect(items).toHaveLength(0);
  });

  it("updateItem changes name and notes", async () => {
    const cat = await createCategory(ctx.client, { name: "Cooking", sort_order: 0 });
    const i = await createItem(ctx.client, { name: "Pan", category_id: cat.id, default_quantity: 1, notes: null });
    const updated = await updateItem(ctx.client, i.id, { name: "Frying pan", notes: "non-stick" });
    expect(updated.name).toBe("Frying pan");
    expect(updated.notes).toBe("non-stick");
  });
});
```

- [ ] **Step 2: Run test — expect fail (module not found)**

```bash
npm test -- items
```
Expected: FAIL.

- [ ] **Step 3: Implement `src/data/items.ts`**

```ts
import type { SupabaseClient } from "@supabase/supabase-js";

export interface Item {
  id: string;
  user_id: string;
  category_id: string;
  name: string;
  default_quantity: number;
  notes: string | null;
  archived_at: string | null;
  created_at: string;
  updated_at: string;
}

export async function listItems(client: SupabaseClient): Promise<Item[]> {
  const { data, error } = await client
    .from("items").select("*").is("archived_at", null).order("name");
  if (error) throw error;
  return (data ?? []) as Item[];
}

export async function createItem(
  client: SupabaseClient,
  input: { name: string; category_id: string; default_quantity: number; notes: string | null }
): Promise<Item> {
  const { data: userData } = await client.auth.getUser();
  if (!userData.user) throw new Error("not authenticated");
  const { data, error } = await client
    .from("items").insert({ ...input, user_id: userData.user.id }).select("*").single();
  if (error) throw error;
  return data as Item;
}

export async function updateItem(
  client: SupabaseClient,
  id: string,
  patch: Partial<Pick<Item, "name" | "category_id" | "default_quantity" | "notes">>
): Promise<Item> {
  const { data, error } = await client
    .from("items").update(patch).eq("id", id).select("*").single();
  if (error) throw error;
  return data as Item;
}

export async function archiveItem(client: SupabaseClient, id: string): Promise<void> {
  const { error } = await client
    .from("items").update({ archived_at: new Date().toISOString() }).eq("id", id);
  if (error) throw error;
}
```

- [ ] **Step 4: Run tests — expect pass**

```bash
npm test -- items
```
Expected: 3 pass.

- [ ] **Step 5: Un-skip and complete the archive test in categories**

In `tests/unit/categories.test.ts`, replace the skipped test with:

```ts
import { createItem, listItems } from "@/data/items";

it("archiveCategory reassigns items and sets archived_at", async () => {
  const oldCat = await createCategory(ctx.client, { name: "Old", sort_order: 0 });
  const newCat = await createCategory(ctx.client, { name: "New", sort_order: 1 });
  const item = await createItem(ctx.client, {
    name: "Stove", category_id: oldCat.id, default_quantity: 1, notes: null,
  });

  await archiveCategory(ctx.client, oldCat.id, newCat.id);

  const cats = await listCategories(ctx.client);
  expect(cats.map((c) => c.id)).toEqual([newCat.id]);
  const items = await listItems(ctx.client);
  expect(items[0].id).toBe(item.id);
  expect(items[0].category_id).toBe(newCat.id);
});

it("archiveCategory throws when reassigning to self", async () => {
  const cat = await createCategory(ctx.client, { name: "Same", sort_order: 0 });
  await expect(archiveCategory(ctx.client, cat.id, cat.id)).rejects.toThrow();
});
```

- [ ] **Step 6: Run all unit tests**

```bash
npm test
```
Expected: all pass.

- [ ] **Step 7: Commit**

```bash
git add -A
git commit -m "Add items data layer and complete archive-with-reassign tests"
```

---

## Task 12: Library page — categories UI

**Files:**
- Create: `src/app/library/page.tsx`, `src/app/library/CategoryList.tsx`, `src/app/library/CategoryForm.tsx`, `src/app/library/ReassignDialog.tsx`, `src/components/Dialog.tsx`
- Create: `tests/component/CategoryList.test.tsx`, `tests/component/ReassignDialog.test.tsx`

- [ ] **Step 1: Create `src/components/Dialog.tsx`**

```tsx
import { type ReactNode } from "react";
export function Dialog({ open, onClose, children }: { open: boolean; onClose: () => void; children: ReactNode }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center p-4 z-50" onClick={onClose}>
      <div className="bg-white rounded p-6 max-w-md w-full" onClick={(e) => e.stopPropagation()}>{children}</div>
    </div>
  );
}
```

- [ ] **Step 2: Write failing component test for `ReassignDialog`**

`tests/component/ReassignDialog.test.tsx`:
```tsx
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, it, expect, vi } from "vitest";
import { ReassignDialog } from "@/app/library/ReassignDialog";

describe("ReassignDialog", () => {
  it("calls onConfirm with selected target id", async () => {
    const onConfirm = vi.fn();
    render(
      <ReassignDialog
        open
        sourceName="Cooking"
        targets={[{ id: "a", name: "Food" }, { id: "b", name: "Misc" }]}
        onConfirm={onConfirm}
        onClose={() => {}}
      />
    );
    await userEvent.selectOptions(screen.getByRole("combobox"), "b");
    await userEvent.click(screen.getByRole("button", { name: /archive/i }));
    expect(onConfirm).toHaveBeenCalledWith("b");
  });

  it("disables archive when no targets exist", () => {
    render(
      <ReassignDialog open sourceName="Only" targets={[]} onConfirm={() => {}} onClose={() => {}} />
    );
    expect(screen.getByRole("button", { name: /archive/i })).toBeDisabled();
  });
});
```

- [ ] **Step 3: Run — expect fail**

```bash
npm test -- ReassignDialog
```

- [ ] **Step 4: Implement `src/app/library/ReassignDialog.tsx`**

```tsx
"use client";
import { useState } from "react";
import { Dialog } from "@/components/Dialog";
import { Button } from "@/components/Button";

interface Props {
  open: boolean;
  sourceName: string;
  targets: { id: string; name: string }[];
  onConfirm: (targetId: string) => void;
  onClose: () => void;
}

export function ReassignDialog({ open, sourceName, targets, onConfirm, onClose }: Props) {
  const [target, setTarget] = useState(targets[0]?.id ?? "");
  const canArchive = targets.length > 0;
  return (
    <Dialog open={open} onClose={onClose}>
      <h2 className="text-lg font-semibold mb-2">Archive "{sourceName}"</h2>
      <p className="mb-4 text-sm text-zinc-700">
        Move its items to another category, then archive.
      </p>
      <select
        className="w-full border rounded px-3 py-2 mb-4"
        value={target}
        onChange={(e) => setTarget(e.target.value)}
        disabled={!canArchive}
      >
        {targets.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
      </select>
      <div className="flex gap-2 justify-end">
        <button onClick={onClose} className="px-4 py-2">Cancel</button>
        <Button disabled={!canArchive} onClick={() => onConfirm(target)}>Archive</Button>
      </div>
    </Dialog>
  );
}
```

- [ ] **Step 5: Run — expect pass**

```bash
npm test -- ReassignDialog
```

- [ ] **Step 6: Implement `src/app/library/CategoryForm.tsx`**

```tsx
"use client";
import { useState } from "react";
import { Input } from "@/components/Input";
import { Button } from "@/components/Button";

export function CategoryForm({ onSubmit }: { onSubmit: (name: string) => Promise<void> }) {
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        if (!name.trim()) return;
        setBusy(true);
        try { await onSubmit(name.trim()); setName(""); } finally { setBusy(false); }
      }}
      className="flex gap-2"
    >
      <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="New category" />
      <Button type="submit" disabled={busy || !name.trim()}>Add</Button>
    </form>
  );
}
```

- [ ] **Step 7: Implement `src/app/library/CategoryList.tsx`**

```tsx
"use client";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { createClient } from "@/lib/supabase/browser";
import { listCategories, createCategory, renameCategory, archiveCategory } from "@/data/categories";
import { queryKeys } from "@/lib/query-keys";
import { CategoryForm } from "./CategoryForm";
import { ReassignDialog } from "./ReassignDialog";

export function CategoryList() {
  const supabase = createClient();
  const qc = useQueryClient();
  const [archiving, setArchiving] = useState<{ id: string; name: string } | null>(null);

  const { data = [] } = useQuery({
    queryKey: queryKeys.categories,
    queryFn: () => listCategories(supabase),
  });

  const create = useMutation({
    mutationFn: (name: string) =>
      createCategory(supabase, { name, sort_order: data.length }),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.categories }),
  });

  const rename = useMutation({
    mutationFn: ({ id, name }: { id: string; name: string }) => renameCategory(supabase, id, name),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.categories }),
  });

  const archive = useMutation({
    mutationFn: ({ id, target }: { id: string; target: string }) => archiveCategory(supabase, id, target),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.categories });
      qc.invalidateQueries({ queryKey: queryKeys.items });
      setArchiving(null);
    },
  });

  return (
    <section className="space-y-4">
      <h2 className="text-xl font-semibold">Categories</h2>
      <CategoryForm onSubmit={(name) => create.mutateAsync(name)} />
      <ul className="divide-y border rounded">
        {data.map((c) => (
          <li key={c.id} className="flex items-center gap-2 px-3 py-2">
            <input
              defaultValue={c.name}
              onBlur={(e) => {
                const v = e.target.value.trim();
                if (v && v !== c.name) rename.mutate({ id: c.id, name: v });
              }}
              className="flex-1"
            />
            <button
              className="text-sm text-red-700"
              onClick={() => setArchiving({ id: c.id, name: c.name })}
            >
              Archive
            </button>
          </li>
        ))}
      </ul>
      <ReassignDialog
        open={!!archiving}
        sourceName={archiving?.name ?? ""}
        targets={data.filter((c) => c.id !== archiving?.id).map((c) => ({ id: c.id, name: c.name }))}
        onConfirm={(target) => archiving && archive.mutate({ id: archiving.id, target })}
        onClose={() => setArchiving(null)}
      />
    </section>
  );
}
```

- [ ] **Step 8: Implement `src/app/library/page.tsx`**

```tsx
import { CategoryList } from "./CategoryList";

export default function LibraryPage() {
  return (
    <main className="max-w-2xl mx-auto p-6 space-y-8">
      <h1 className="text-3xl font-bold">Library</h1>
      <CategoryList />
    </main>
  );
}
```

- [ ] **Step 9: Manual smoke test**

Run `npm run dev`, sign in, visit `/library`. Add two categories. Rename one (blur). Archive one — reassign to the other. Verify it disappears.

- [ ] **Step 10: Commit**

```bash
git add -A
git commit -m "Add library page with categories CRUD and archive-with-reassign"
```

---

## Task 13: Library page — items UI

**Files:**
- Create: `src/app/library/ItemList.tsx`, `src/app/library/ItemForm.tsx`
- Modify: `src/app/library/page.tsx` (mount `ItemList`)

- [ ] **Step 1: Implement `src/app/library/ItemForm.tsx`**

```tsx
"use client";
import { useState } from "react";
import { Input } from "@/components/Input";
import { Button } from "@/components/Button";

interface Props {
  categories: { id: string; name: string }[];
  onSubmit: (input: { name: string; category_id: string; default_quantity: number; notes: string | null }) => Promise<void>;
}

export function ItemForm({ categories, onSubmit }: Props) {
  const [name, setName] = useState("");
  const [categoryId, setCategoryId] = useState(categories[0]?.id ?? "");
  const [qty, setQty] = useState(1);
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);

  const disabled = busy || !name.trim() || !categoryId;
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        if (disabled) return;
        setBusy(true);
        try {
          await onSubmit({
            name: name.trim(),
            category_id: categoryId,
            default_quantity: qty,
            notes: notes.trim() || null,
          });
          setName(""); setNotes(""); setQty(1);
        } finally { setBusy(false); }
      }}
      className="grid grid-cols-1 md:grid-cols-4 gap-2"
    >
      <Input placeholder="Item name" value={name} onChange={(e) => setName(e.target.value)} />
      <select className="border rounded px-3 py-2" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
        {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
      </select>
      <Input type="number" min={1} value={qty} onChange={(e) => setQty(Number(e.target.value))} />
      <div className="flex gap-2">
        <Input placeholder="Notes" value={notes} onChange={(e) => setNotes(e.target.value)} />
        <Button type="submit" disabled={disabled}>Add</Button>
      </div>
    </form>
  );
}
```

- [ ] **Step 2: Implement `src/app/library/ItemList.tsx`**

```tsx
"use client";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState, useMemo } from "react";
import { createClient } from "@/lib/supabase/browser";
import { listItems, createItem, updateItem, archiveItem } from "@/data/items";
import { listCategories } from "@/data/categories";
import { queryKeys } from "@/lib/query-keys";
import { Input } from "@/components/Input";
import { ItemForm } from "./ItemForm";

export function ItemList() {
  const supabase = createClient();
  const qc = useQueryClient();
  const [search, setSearch] = useState("");

  const { data: items = [] } = useQuery({ queryKey: queryKeys.items, queryFn: () => listItems(supabase) });
  const { data: cats = [] } = useQuery({ queryKey: queryKeys.categories, queryFn: () => listCategories(supabase) });

  const create = useMutation({
    mutationFn: (input: Parameters<typeof createItem>[1]) => createItem(supabase, input),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.items }),
  });
  const update = useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: Parameters<typeof updateItem>[2] }) =>
      updateItem(supabase, id, patch),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.items }),
  });
  const archive = useMutation({
    mutationFn: (id: string) => archiveItem(supabase, id),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.items }),
  });

  const grouped = useMemo(() => {
    const term = search.trim().toLowerCase();
    const filtered = term ? items.filter((i) => i.name.toLowerCase().includes(term)) : items;
    const byCat = new Map<string, typeof items>();
    for (const it of filtered) {
      const arr = byCat.get(it.category_id) ?? [];
      arr.push(it); byCat.set(it.category_id, arr);
    }
    return cats.map((c) => ({ category: c, items: byCat.get(c.id) ?? [] }));
  }, [items, cats, search]);

  return (
    <section className="space-y-4">
      <h2 className="text-xl font-semibold">Items</h2>
      <ItemForm categories={cats} onSubmit={(input) => create.mutateAsync(input)} />
      <Input placeholder="Search items…" value={search} onChange={(e) => setSearch(e.target.value)} />
      <div className="space-y-4">
        {grouped.map(({ category, items }) => (
          <div key={category.id}>
            <h3 className="font-medium mb-1">{category.name}</h3>
            <ul className="divide-y border rounded">
              {items.length === 0 && <li className="px-3 py-2 text-zinc-500 text-sm">No items</li>}
              {items.map((it) => (
                <li key={it.id} className="flex items-center gap-2 px-3 py-2">
                  <input
                    defaultValue={it.name}
                    onBlur={(e) => {
                      const v = e.target.value.trim();
                      if (v && v !== it.name) update.mutate({ id: it.id, patch: { name: v } });
                    }}
                    className="flex-1"
                  />
                  <input
                    type="number" min={1} defaultValue={it.default_quantity}
                    onBlur={(e) => {
                      const v = Number(e.target.value);
                      if (v >= 1 && v !== it.default_quantity) update.mutate({ id: it.id, patch: { default_quantity: v } });
                    }}
                    className="w-16 border rounded px-2 py-1"
                  />
                  <button className="text-sm text-red-700" onClick={() => archive.mutate(it.id)}>Archive</button>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}
```

- [ ] **Step 3: Modify `src/app/library/page.tsx`**

```tsx
import { CategoryList } from "./CategoryList";
import { ItemList } from "./ItemList";

export default function LibraryPage() {
  return (
    <main className="max-w-2xl mx-auto p-6 space-y-8">
      <h1 className="text-3xl font-bold">Library</h1>
      <CategoryList />
      <ItemList />
    </main>
  );
}
```

- [ ] **Step 4: Manual smoke test**

`npm run dev`, sign in, visit `/library`. Create category → create item under it → rename inline → change qty → search → archive. All should work; archived items disappear from list.

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "Add items UI with grouping, search, and inline edit"
```

---

## Task 14: End-to-end test — login & library flow

**Files:**
- Create: `tests/e2e/library.spec.ts`

We'll use a magic-link bypass: in local dev, sign in via the admin client by setting a session cookie before navigation. To keep the test simple, we use Supabase's password sign-in for the test user (Inbucket-driven magic link in CI is brittle).

- [ ] **Step 1: Write E2E test**

`tests/e2e/library.spec.ts`:
```ts
import { test, expect } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";

const URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const ALLOWED = process.env.ALLOWED_EMAIL!;

test("library: create category and item, archive item", async ({ page, context }) => {
  // Ensure the allowlisted user exists with a known password
  const admin = createClient(URL, SERVICE, { auth: { persistSession: false } });
  const list = await admin.auth.admin.listUsers();
  const existing = list.data.users.find((u) => u.email?.toLowerCase() === ALLOWED.toLowerCase());
  if (!existing) {
    await admin.auth.admin.createUser({ email: ALLOWED, password: "test-password-123", email_confirm: true });
  } else {
    await admin.auth.admin.updateUserById(existing.id, { password: "test-password-123" });
  }

  // Sign in via API and inject session cookies
  const supa = createClient(URL, ANON, { auth: { persistSession: false } });
  const { data, error } = await supa.auth.signInWithPassword({ email: ALLOWED, password: "test-password-123" });
  if (error || !data.session) throw error ?? new Error("no session");

  // Set cookies that @supabase/ssr will read
  const projectRef = new URL(URL).hostname.split(".")[0]; // "127" for local; cookie name is fine either way
  const cookieName = `sb-${projectRef}-auth-token`;
  await context.addCookies([{
    name: cookieName,
    value: JSON.stringify([data.session.access_token, data.session.refresh_token, null, null, null]),
    domain: "localhost",
    path: "/",
    httpOnly: false,
    secure: false,
    sameSite: "Lax",
  }]);

  await page.goto("/library");
  await expect(page.getByRole("heading", { name: "Library" })).toBeVisible();

  // Create a category
  await page.getByPlaceholder("New category").fill("Cooking");
  await page.getByRole("button", { name: "Add" }).first().click();
  await expect(page.getByDisplayValue("Cooking")).toBeVisible();

  // Create an item
  await page.getByPlaceholder("Item name").fill("Stove");
  await page.getByPlaceholder("Notes").fill("propane");
  await page.locator("form").last().getByRole("button", { name: "Add" }).click();
  await expect(page.getByDisplayValue("Stove")).toBeVisible();

  // Archive the item
  await page.getByRole("button", { name: "Archive" }).last().click();
  await expect(page.getByDisplayValue("Stove")).not.toBeVisible();
});

test.afterAll(async () => {
  // Clean test data — wipe categories/items for the user
  const admin = createClient(URL, SERVICE, { auth: { persistSession: false } });
  const list = await admin.auth.admin.listUsers();
  const u = list.data.users.find((x) => x.email?.toLowerCase() === ALLOWED.toLowerCase());
  if (u) {
    await admin.from("items").delete().eq("user_id", u.id);
    await admin.from("categories").delete().eq("user_id", u.id);
  }
});
```

- [ ] **Step 2: Run E2E**

Ensure `npx supabase start` is running. Then:
```bash
npm run test:e2e
```
Expected: 1 test passes.

- [ ] **Step 3: If cookie name mismatches**

If the test fails at `page.goto("/library")` with a redirect to `/login`, run `npm run dev`, sign in via magic link, open DevTools → Application → Cookies, and copy the actual `sb-*-auth-token` cookie name into `cookieName` in the test.

- [ ] **Step 4: Commit**

```bash
git add -A
git commit -m "Add E2E test for library create/archive flow"
```

---

## Task 15: Final verification

- [ ] **Step 1: Run all tests**

```bash
npm test && npm run test:e2e
```
Expected: all green.

- [ ] **Step 2: Type-check and lint**

```bash
npx tsc --noEmit
npm run lint
```
Expected: no errors.

- [ ] **Step 3: Manual run-through**

Reset Supabase to clean state, sign in fresh, walk through:
1. Land on `/library` after magic-link login.
2. Create 2 categories.
3. Create 3 items spread across them.
4. Rename an item inline.
5. Search for an item by partial name.
6. Archive a category — reassign its items to the other category — verify items moved.
7. Sign out (manually clear cookies for now; sign-out UI lands in Plan 2).

- [ ] **Step 4: Final commit**

```bash
git commit --allow-empty -m "Plan 1 (Foundation & Library) complete"
```

---

## Out of scope (deferred to later plans)

- Templates, trips, packing view → **Plan 2**
- PWA manifest, service worker, IndexedDB persister, offline outbox → **Plan 3**
- Sign-out UI, account/profile page → Plan 2
- Drag-to-reorder for categories — current `reorderCategories` exists but no UI yet; can be added in Plan 2 if needed
