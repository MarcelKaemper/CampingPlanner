import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { createTestUser } from "../_helpers/supabase";
import { createCategory } from "@/data/categories";
import { createItem } from "@/data/items";
import {
  listTemplates,
  createTemplate,
  renameTemplate,
  archiveTemplate,
  listTemplateItems,
  setTemplateItem,
  removeTemplateItem,
} from "@/data/templates";

let ctx: Awaited<ReturnType<typeof createTestUser>>;
beforeEach(async () => { ctx = await createTestUser(); });
afterEach(async () => { await ctx.cleanup(); });

describe("templates data layer", () => {
  it("createTemplate persists and listTemplates returns it", async () => {
    const t = await createTemplate(ctx.client, { name: "Festival", description: null });
    expect(t.name).toBe("Festival");
    const list = await listTemplates(ctx.client);
    expect(list.map((x) => x.id)).toContain(t.id);
  });

  it("listTemplates excludes archived", async () => {
    const t = await createTemplate(ctx.client, { name: "Old", description: null });
    await archiveTemplate(ctx.client, t.id);
    const list = await listTemplates(ctx.client);
    expect(list).toHaveLength(0);
  });

  it("renameTemplate updates the name", async () => {
    const t = await createTemplate(ctx.client, { name: "Initial", description: null });
    const updated = await renameTemplate(ctx.client, t.id, "Renamed");
    expect(updated.name).toBe("Renamed");
  });

  it("setTemplateItem inserts and updates item quantity", async () => {
    const t = await createTemplate(ctx.client, { name: "T1", description: null });
    const cat = await createCategory(ctx.client, { name: "Cooking", sort_order: 0 });
    const item = await createItem(ctx.client, { name: "Stove", category_id: cat.id, default_quantity: 1, notes: null });

    await setTemplateItem(ctx.client, t.id, item.id, 2);
    let rows = await listTemplateItems(ctx.client, t.id);
    expect(rows).toHaveLength(1);
    expect(rows[0].quantity).toBe(2);
    expect(rows[0].item.name).toBe("Stove");

    await setTemplateItem(ctx.client, t.id, item.id, 5);
    rows = await listTemplateItems(ctx.client, t.id);
    expect(rows[0].quantity).toBe(5);
  });

  it("removeTemplateItem deletes the row", async () => {
    const t = await createTemplate(ctx.client, { name: "T", description: null });
    const cat = await createCategory(ctx.client, { name: "Cat", sort_order: 0 });
    const item = await createItem(ctx.client, { name: "Spoon", category_id: cat.id, default_quantity: 1, notes: null });
    await setTemplateItem(ctx.client, t.id, item.id, 1);
    await removeTemplateItem(ctx.client, t.id, item.id);
    const rows = await listTemplateItems(ctx.client, t.id);
    expect(rows).toEqual([]);
  });

  it("RLS prevents reading other users' templates", async () => {
    await createTemplate(ctx.client, { name: "Mine", description: null });
    const other = await createTestUser();
    try {
      const result = await listTemplates(other.client);
      expect(result).toEqual([]);
    } finally {
      await other.cleanup();
    }
  });
});
