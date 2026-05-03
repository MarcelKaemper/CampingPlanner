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
