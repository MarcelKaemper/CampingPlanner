import { test, expect } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const ALLOWED = process.env.ALLOWED_EMAIL!;
const PASSWORD = "test-password-123";

function adminClient() {
  return createClient(SUPABASE_URL, SERVICE, { auth: { persistSession: false } });
}

async function ensureAllowedUser() {
  const admin = adminClient();
  const list = await admin.auth.admin.listUsers();
  const existing = list.data.users.find(
    (u) => u.email?.toLowerCase() === ALLOWED.toLowerCase()
  );
  if (!existing) {
    const { error } = await admin.auth.admin.createUser({
      email: ALLOWED,
      password: PASSWORD,
      email_confirm: true,
    });
    if (error) throw error;
  } else {
    const { error } = await admin.auth.admin.updateUserById(existing.id, {
      password: PASSWORD,
    });
    if (error) throw error;
  }
}

async function cleanupAllowedUserData() {
  const admin = adminClient();
  const list = await admin.auth.admin.listUsers();
  const u = list.data.users.find(
    (x) => x.email?.toLowerCase() === ALLOWED.toLowerCase()
  );
  if (u) {
    await admin.from("items").delete().eq("user_id", u.id);
    await admin.from("categories").delete().eq("user_id", u.id);
  }
}

test.beforeAll(async () => {
  await ensureAllowedUser();
  await cleanupAllowedUserData();
});

test.afterAll(async () => {
  await cleanupAllowedUserData();
});

test("library: create category and item, archive item", async ({ page, context }) => {
  // Sign in via the GoTrue password endpoint to obtain access/refresh tokens.
  const tokenRes = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      apikey: ANON,
      Authorization: `Bearer ${ANON}`,
    },
    body: JSON.stringify({ email: ALLOWED, password: PASSWORD }),
  });
  if (!tokenRes.ok) {
    throw new Error(`sign-in failed: ${tokenRes.status} ${await tokenRes.text()}`);
  }
  const session = (await tokenRes.json()) as {
    access_token: string;
    refresh_token: string;
    expires_in: number;
    expires_at?: number;
    token_type: string;
    user: unknown;
  };

  // Build the cookie value the way @supabase/ssr expects: a "base64-" prefix
  // followed by base64url-encoded JSON of the session payload that
  // GoTrueClient persists to storage.
  const sessionPayload = {
    access_token: session.access_token,
    refresh_token: session.refresh_token,
    expires_in: session.expires_in,
    expires_at:
      session.expires_at ?? Math.floor(Date.now() / 1000) + session.expires_in,
    token_type: session.token_type,
    user: session.user,
  };
  const json = JSON.stringify(sessionPayload);
  const base64url = Buffer.from(json, "utf8")
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
  const cookieValue = `base64-${base64url}`;

  // Cookie name is derived by supabase-js from the URL hostname:
  //   `sb-${hostname.split(".")[0]}-auth-token`
  // For http://127.0.0.1:54321 → `sb-127-auth-token`.
  const hostname = new URL(SUPABASE_URL).hostname;
  const cookieName = `sb-${hostname.split(".")[0]}-auth-token`;

  await context.addCookies([
    {
      name: cookieName,
      value: cookieValue,
      domain: "localhost",
      path: "/",
      httpOnly: false,
      secure: false,
      sameSite: "Lax",
    },
  ]);

  await page.goto("/library");
  await expect(page.getByRole("heading", { name: "Library" })).toBeVisible({
    timeout: 10_000,
  });

  // Create a category
  await page.getByPlaceholder("New category").fill("Cooking");
  await page.locator("form").first().getByRole("button", { name: "Add" }).click();
  await expect(page.locator("input[value='Cooking']")).toBeVisible();

  // Create an item — select the category we just created (form's default
  // categoryId may have been "" if the dropdown rendered before categories
  // loaded), then fill the rest.
  await page.locator("form").last().locator("select").selectOption({ label: "Cooking" });
  await page.getByPlaceholder("Item name").fill("Stove");
  await page.getByPlaceholder("Notes").fill("propane");
  await page.locator("form").last().getByRole("button", { name: "Add" }).click();
  await expect(page.locator("input[value='Stove']")).toBeVisible();

  // Archive the item — the item row contains the "Stove" input plus an
  // Archive button. Scope to the row that holds that input.
  const stoveRow = page.locator("li").filter({ has: page.locator("input[value='Stove']") });
  await stoveRow.getByRole("button", { name: "Archive" }).click();
  await expect(page.locator("input[value='Stove']")).toHaveCount(0);
});
