"use client";
import { useState } from "react";
import { Input } from "@/components/Input";
import { Button } from "@/components/Button";

export function CategoryForm({ onSubmit }: { onSubmit: (name: string) => Promise<void> }) {
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        if (!name.trim()) return;
        setBusy(true);
        try { await onSubmit(name.trim()); setName(""); } finally { setBusy(false); }
      }}
      className="flex gap-2"
    >
      <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="New category" />
      <Button type="submit" disabled={busy || !name.trim()}>Add</Button>
    </form>
  );
}
