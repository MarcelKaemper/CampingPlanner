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
