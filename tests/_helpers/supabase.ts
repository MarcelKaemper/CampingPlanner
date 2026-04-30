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
