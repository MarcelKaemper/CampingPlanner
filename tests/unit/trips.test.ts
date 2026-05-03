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
