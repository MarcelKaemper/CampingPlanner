import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { createTestUser } from "../_helpers/supabase";
import { listCategories, createCategory, archiveCategory } from "@/data/categories";
import { createItem, listItems } from "@/data/items";

let ctx: Awaited<ReturnType<typeof createTestUser>>;
beforeEach(async () => { ctx = await createTestUser(); });
afterEach(async () => { await ctx.cleanup(); });

describe("categories data layer", () => {
  it("listCategories returns empty for new user", async () => {
    const result = await listCategories(ctx.client);
    expect(result).toEqual([]);
  });

  it("createCategory persists and returns the row", async () => {
    const created = await createCategory(ctx.client, { name: "Cooking", sort_order: 0 });
    expect(created.name).toBe("Cooking");
    expect(created.id).toBeDefined();
  });

  it("listCategories excludes archived", async () => {
    const c = await createCategory(ctx.client, { name: "Old", sort_order: 0 });
    await ctx.client.from("categories").update({ archived_at: new Date().toISOString() }).eq("id", c.id);
    const result = await listCategories(ctx.client);
    expect(result).toHaveLength(0);
  });

  it("RLS prevents reading other users' categories", async () => {
    await createCategory(ctx.client, { name: "Mine", sort_order: 0 });
    const other = await createTestUser();
    try {
      const otherResults = await listCategories(other.client);
      expect(otherResults).toEqual([]);
    } finally { await other.cleanup(); }
  });

  it("archiveCategory reassigns items and sets archived_at", async () => {
    const oldCat = await createCategory(ctx.client, { name: "Old", sort_order: 0 });
    const newCat = await createCategory(ctx.client, { name: "New", sort_order: 1 });
    const item = await createItem(ctx.client, {
      name: "Stove", category_id: oldCat.id, default_quantity: 1, notes: null,
    });

    await archiveCategory(ctx.client, oldCat.id, newCat.id);

    const cats = await listCategories(ctx.client);
    expect(cats.map((c) => c.id)).toEqual([newCat.id]);
    const items = await listItems(ctx.client);
    expect(items[0].id).toBe(item.id);
    expect(items[0].category_id).toBe(newCat.id);
  });

  it("archiveCategory throws when reassigning to self", async () => {
    const cat = await createCategory(ctx.client, { name: "Same", sort_order: 0 });
    await expect(archiveCategory(ctx.client, cat.id, cat.id)).rejects.toThrow();
  });
});
