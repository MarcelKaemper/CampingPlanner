import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { createTestUser } from "../_helpers/supabase";
import { listCategories, createCategory } from "@/data/categories";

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
});
