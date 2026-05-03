import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { createTestUser } from "../_helpers/supabase";
import { createCategory } from "@/data/categories";
import { createItem } from "@/data/items";
import { createTrip } from "@/data/trips";
import {
  listTripItems,
  addTripItem,
  updateTripItem,
  removeTripItem,
  setPacked,
} from "@/data/trip-items";

let ctx: Awaited<ReturnType<typeof createTestUser>>;
beforeEach(async () => { ctx = await createTestUser(); });
afterEach(async () => { await ctx.cleanup(); });

describe("trip-items data layer", () => {
  async function setupTripWithItem() {
    const cat = await createCategory(ctx.client, { name: "Cooking", sort_order: 0 });
    const item = await createItem(ctx.client, {
      name: "Pan", category_id: cat.id, default_quantity: 1, notes: null,
    });
    const trip = await createTrip(ctx.client, { name: "T", date_from: null, date_to: null });
    return { cat, item, trip };
  }

  it("addTripItem creates a row with item join", async () => {
    const { item, trip } = await setupTripWithItem();
    const row = await addTripItem(ctx.client, trip.id, item.id, 2);
    expect(row.quantity).toBe(2);
    expect(row.packed).toBe(false);
    expect(row.item.name).toBe("Pan");
  });

  it("listTripItems returns rows with joined item info", async () => {
    const { item, trip } = await setupTripWithItem();
    await addTripItem(ctx.client, trip.id, item.id, 1);
    const rows = await listTripItems(ctx.client, trip.id);
    expect(rows).toHaveLength(1);
    expect(rows[0].item.name).toBe("Pan");
    expect(rows[0].item.category_id).toBeDefined();
  });

  it("setPacked toggles the packed flag", async () => {
    const { item, trip } = await setupTripWithItem();
    const row = await addTripItem(ctx.client, trip.id, item.id, 1);
    await setPacked(ctx.client, row.id, true);
    const rows = await listTripItems(ctx.client, trip.id);
    expect(rows[0].packed).toBe(true);
  });

  it("updateTripItem patches quantity and note", async () => {
    const { item, trip } = await setupTripWithItem();
    const row = await addTripItem(ctx.client, trip.id, item.id, 1);
    await updateTripItem(ctx.client, row.id, { quantity: 3, note: "bring two" });
    const rows = await listTripItems(ctx.client, trip.id);
    expect(rows[0].quantity).toBe(3);
    expect(rows[0].note).toBe("bring two");
  });

  it("removeTripItem deletes the row", async () => {
    const { item, trip } = await setupTripWithItem();
    const row = await addTripItem(ctx.client, trip.id, item.id, 1);
    await removeTripItem(ctx.client, row.id);
    const rows = await listTripItems(ctx.client, trip.id);
    expect(rows).toEqual([]);
  });

  it("addTripItem twice for the same item rejects (unique constraint)", async () => {
    const { item, trip } = await setupTripWithItem();
    await addTripItem(ctx.client, trip.id, item.id, 1);
    await expect(addTripItem(ctx.client, trip.id, item.id, 1)).rejects.toThrow();
  });
});
