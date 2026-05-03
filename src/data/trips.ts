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
