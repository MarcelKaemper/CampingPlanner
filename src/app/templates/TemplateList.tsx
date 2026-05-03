"use client";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/browser";
import { listTemplates, createTemplate, archiveTemplate } from "@/data/templates";
import { queryKeys } from "@/lib/query-keys";
import { Input } from "@/components/Input";
import { Button } from "@/components/Button";

export function TemplateList() {
  const supabase = createClient();
  const qc = useQueryClient();
  const [name, setName] = useState("");

  const { data = [] } = useQuery({
    queryKey: queryKeys.templates,
    queryFn: () => listTemplates(supabase),
  });

  const create = useMutation({
    mutationFn: (n: string) => createTemplate(supabase, { name: n, description: null }),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.templates }),
  });

  const archive = useMutation({
    mutationFn: (id: string) => archiveTemplate(supabase, id),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.templates }),
  });

  return (
    <section className="space-y-4">
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (!name.trim()) return;
          await create.mutateAsync(name.trim());
          setName("");
        }}
        className="flex gap-2"
      >
        <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="New template" />
        <Button type="submit" disabled={!name.trim() || create.isPending}>Add</Button>
      </form>
      <ul className="divide-y border rounded">
        {data.length === 0 && (
          <li className="px-3 py-2 text-zinc-500 text-sm">No templates yet</li>
        )}
        {data.map((t) => (
          <li key={t.id} className="flex items-center gap-2 px-3 py-2">
            <Link href={`/templates/${t.id}`} className="flex-1 hover:underline">
              {t.name}
            </Link>
            <button
              className="text-sm text-red-700"
              onClick={() => archive.mutate(t.id)}
            >
              Archive
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
