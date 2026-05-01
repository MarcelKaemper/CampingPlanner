"use client";
import { useState } from "react";
import { Input } from "@/components/Input";
import { Button } from "@/components/Button";

interface Props {
  categories: { id: string; name: string }[];
  onSubmit: (input: { name: string; category_id: string; default_quantity: number; notes: string | null }) => Promise<void>;
}

export function ItemForm({ categories, onSubmit }: Props) {
  const [name, setName] = useState("");
  const [categoryId, setCategoryId] = useState(categories[0]?.id ?? "");
  const [qty, setQty] = useState(1);
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);

  const disabled = busy || !name.trim() || !categoryId;
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        if (disabled) return;
        setBusy(true);
        try {
          await onSubmit({
            name: name.trim(),
            category_id: categoryId,
            default_quantity: qty,
            notes: notes.trim() || null,
          });
          setName(""); setNotes(""); setQty(1);
        } finally { setBusy(false); }
      }}
      className="grid grid-cols-1 md:grid-cols-4 gap-2"
    >
      <Input placeholder="Item name" value={name} onChange={(e) => setName(e.target.value)} />
      <select className="border rounded px-3 py-2" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
        {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
      </select>
      <Input type="number" min={1} value={qty} onChange={(e) => setQty(Number(e.target.value))} />
      <div className="flex gap-2">
        <Input placeholder="Notes" value={notes} onChange={(e) => setNotes(e.target.value)} />
        <Button type="submit" disabled={disabled}>Add</Button>
      </div>
    </form>
  );
}
