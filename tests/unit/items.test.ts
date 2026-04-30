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
