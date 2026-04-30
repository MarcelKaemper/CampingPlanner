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
