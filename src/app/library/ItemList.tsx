"use client";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState, useMemo } from "react";
import { createClient } from "@/lib/supabase/browser";
import { listItems, createItem, updateItem, archiveItem } from "@/data/items";
import { listCategories } from "@/data/categories";
import { queryKeys } from "@/lib/query-keys";
import { Input } from "@/components/Input";
import { ItemForm } from "./ItemForm";

export function ItemList() {
  const supabase = createClient();
  const qc = useQueryClient();
  const [search, setSearch] = useState("");

  const { data: items = [] } = useQuery({ queryKey: queryKeys.items, queryFn: () => listItems(supabase) });
  const { data: cats = [] } = useQuery({ queryKey: queryKeys.categories, queryFn: () => listCategories(supabase) });

  const create = useMutation({
    mutationFn: (input: Parameters<typeof createItem>[1]) => createItem(supabase, input),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.items }),
  });
  const update = useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: Parameters<typeof updateItem>[2] }) =>
      updateItem(supabase, id, patch),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.items }),
  });
  const archive = useMutation({
    mutationFn: (id: string) => archiveItem(supabase, id),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.items }),
  });

  const grouped = useMemo(() => {
    const term = search.trim().toLowerCase();
    const filtered = term ? items.filter((i) => i.name.toLowerCase().includes(term)) : items;
    const byCat = new Map<string, typeof items>();
    for (const it of filtered) {
      const arr = byCat.get(it.category_id) ?? [];
      arr.push(it); byCat.set(it.category_id, arr);
    }
    return cats.map((c) => ({ category: c, items: byCat.get(c.id) ?? [] }));
  }, [items, cats, search]);

  return (
    <section className="space-y-4">
      <h2 className="text-xl font-semibold">Items</h2>
      <ItemForm categories={cats} onSubmit={async (input) => { await create.mutateAsync(input); }} />
      <Input placeholder="Search items…" value={search} onChange={(e) => setSearch(e.target.value)} />
      <div className="space-y-4">
        {grouped.map(({ category, items }) => (
          <div key={category.id}>
            <h3 className="font-medium mb-1">{category.name}</h3>
            <ul className="divide-y border rounded">
              {items.length === 0 && <li className="px-3 py-2 text-zinc-500 text-sm">No items</li>}
              {items.map((it) => (
                <li key={it.id} className="flex items-center gap-2 px-3 py-2">
                  <input
                    defaultValue={it.name}
                    onBlur={(e) => {
                      const v = e.target.value.trim();
                      if (v && v !== it.name) update.mutate({ id: it.id, patch: { name: v } });
                    }}
                    className="flex-1"
                  />
                  <input
                    type="number" min={1} defaultValue={it.default_quantity}
                    onBlur={(e) => {
                      const v = Number(e.target.value);
                      if (v >= 1 && v !== it.default_quantity) update.mutate({ id: it.id, patch: { default_quantity: v } });
                    }}
                    className="w-16 border rounded px-2 py-1"
                  />
                  <button className="text-sm text-red-700" onClick={() => archive.mutate(it.id)}>Archive</button>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}
