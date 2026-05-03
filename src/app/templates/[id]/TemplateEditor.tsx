"use client";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/browser";
import {
  listTemplateItems,
  setTemplateItem,
  removeTemplateItem,
  renameTemplate,
  listTemplates,
} from "@/data/templates";
import { listItems } from "@/data/items";
import { listCategories } from "@/data/categories";
import { queryKeys } from "@/lib/query-keys";
import { Input } from "@/components/Input";

export function TemplateEditor({ templateId }: { templateId: string }) {
  const supabase = createClient();
  const qc = useQueryClient();

  const { data: templates = [] } = useQuery({
    queryKey: queryKeys.templates,
    queryFn: () => listTemplates(supabase),
  });
  const template = templates.find((t) => t.id === templateId);

  const { data: rows = [] } = useQuery({
    queryKey: queryKeys.template(templateId),
    queryFn: () => listTemplateItems(supabase, templateId),
  });
  const { data: allItems = [] } = useQuery({
    queryKey: queryKeys.items,
    queryFn: () => listItems(supabase),
  });
  const { data: cats = [] } = useQuery({
    queryKey: queryKeys.categories,
    queryFn: () => listCategories(supabase),
  });

  const [search, setSearch] = useState("");

  const setItem = useMutation({
    mutationFn: (input: { itemId: string; quantity: number }) =>
      setTemplateItem(supabase, templateId, input.itemId, input.quantity),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.template(templateId) }),
  });
  const removeItem = useMutation({
    mutationFn: (itemId: string) => removeTemplateItem(supabase, templateId, itemId),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.template(templateId) }),
  });
  const rename = useMutation({
    mutationFn: (name: string) => renameTemplate(supabase, templateId, name),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.templates }),
  });

  const includedIds = useMemo(() => new Set(rows.map((r) => r.item_id)), [rows]);
  const term = search.trim().toLowerCase();

  const grouped = useMemo(() => {
    const filtered = term
      ? allItems.filter((i) => i.name.toLowerCase().includes(term))
      : allItems;
    const byCat = new Map<string, typeof allItems>();
    for (const it of filtered) {
      const arr = byCat.get(it.category_id) ?? [];
      arr.push(it);
      byCat.set(it.category_id, arr);
    }
    return cats.map((c) => ({ category: c, items: byCat.get(c.id) ?? [] }));
  }, [allItems, cats, term]);

  if (!template) {
    return <p className="text-zinc-500">Template not found.</p>;
  }

  return (
    <div className="space-y-6">
      <div>
        <Link href="/templates" className="text-sm text-zinc-600 hover:underline">
          ← Templates
        </Link>
      </div>
      <input
        defaultValue={template.name}
        onBlur={(e) => {
          const v = e.target.value.trim();
          if (v && v !== template.name) rename.mutate(v);
        }}
        className="text-2xl font-bold w-full border-b border-transparent focus:border-zinc-300 focus:outline-none"
      />
      <Input placeholder="Search library…" value={search} onChange={(e) => setSearch(e.target.value)} />
      <div className="space-y-4">
        {grouped.map(({ category, items }) => (
          <section key={category.id}>
            <h3 className="font-medium mb-1">{category.name}</h3>
            <ul className="divide-y border rounded">
              {items.length === 0 && (
                <li className="px-3 py-2 text-zinc-500 text-sm">No items</li>
              )}
              {items.map((it) => {
                const row = rows.find((r) => r.item_id === it.id);
                const included = includedIds.has(it.id);
                return (
                  <li key={it.id} className="flex items-center gap-2 px-3 py-2">
                    <input
                      type="checkbox"
                      checked={included}
                      onChange={(e) => {
                        if (e.target.checked) {
                          setItem.mutate({ itemId: it.id, quantity: it.default_quantity });
                        } else {
                          removeItem.mutate(it.id);
                        }
                      }}
                    />
                    <span className="flex-1">{it.name}</span>
                    {included && (
                      <input
                        type="number"
                        min={1}
                        defaultValue={row?.quantity ?? 1}
                        onBlur={(e) => {
                          const v = Number(e.target.value);
                          if (v >= 1 && row && v !== row.quantity) {
                            setItem.mutate({ itemId: it.id, quantity: v });
                          }
                        }}
                        className="w-16 border rounded px-2 py-1"
                      />
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
