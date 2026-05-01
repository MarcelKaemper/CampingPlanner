"use client";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { createClient } from "@/lib/supabase/browser";
import { listCategories, createCategory, renameCategory, archiveCategory } from "@/data/categories";
import { queryKeys } from "@/lib/query-keys";
import { CategoryForm } from "./CategoryForm";
import { ReassignDialog } from "./ReassignDialog";

export function CategoryList() {
  const supabase = createClient();
  const qc = useQueryClient();
  const [archiving, setArchiving] = useState<{ id: string; name: string } | null>(null);

  const { data = [] } = useQuery({
    queryKey: queryKeys.categories,
    queryFn: () => listCategories(supabase),
  });

  const create = useMutation({
    mutationFn: (name: string) =>
      createCategory(supabase, { name, sort_order: data.length }),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.categories }),
  });

  const rename = useMutation({
    mutationFn: ({ id, name }: { id: string; name: string }) => renameCategory(supabase, id, name),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.categories }),
  });

  const archive = useMutation({
    mutationFn: ({ id, target }: { id: string; target: string }) => archiveCategory(supabase, id, target),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.categories });
      qc.invalidateQueries({ queryKey: queryKeys.items });
      setArchiving(null);
    },
  });

  return (
    <section className="space-y-4">
      <h2 className="text-xl font-semibold">Categories</h2>
      <CategoryForm onSubmit={async (name) => { await create.mutateAsync(name); }} />
      <ul className="divide-y border rounded">
        {data.map((c) => (
          <li key={c.id} className="flex items-center gap-2 px-3 py-2">
            <input
              defaultValue={c.name}
              onBlur={(e) => {
                const v = e.target.value.trim();
                if (v && v !== c.name) rename.mutate({ id: c.id, name: v });
              }}
              className="flex-1"
            />
            <button
              className="text-sm text-red-700"
              onClick={() => setArchiving({ id: c.id, name: c.name })}
            >
              Archive
            </button>
          </li>
        ))}
      </ul>
      <ReassignDialog
        open={!!archiving}
        sourceName={archiving?.name ?? ""}
        targets={data.filter((c) => c.id !== archiving?.id).map((c) => ({ id: c.id, name: c.name }))}
        onConfirm={(target) => archiving && archive.mutate({ id: archiving.id, target })}
        onClose={() => setArchiving(null)}
      />
    </section>
  );
}
