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
