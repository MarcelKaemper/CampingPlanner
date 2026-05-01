"use client";
import { useState } from "react";
import { Dialog } from "@/components/Dialog";
import { Button } from "@/components/Button";

interface Props {
  open: boolean;
  sourceName: string;
  targets: { id: string; name: string }[];
  onConfirm: (targetId: string) => void;
  onClose: () => void;
}

export function ReassignDialog({ open, sourceName, targets, onConfirm, onClose }: Props) {
  const [target, setTarget] = useState(targets[0]?.id ?? "");
  const canArchive = targets.length > 0;
  return (
    <Dialog open={open} onClose={onClose}>
      <h2 className="text-lg font-semibold mb-2">Archive &quot;{sourceName}&quot;</h2>
      <p className="mb-4 text-sm text-zinc-700">
        Move its items to another category, then archive.
      </p>
      <select
        className="w-full border rounded px-3 py-2 mb-4"
        value={target}
        onChange={(e) => setTarget(e.target.value)}
        disabled={!canArchive}
      >
        {targets.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
      </select>
      <div className="flex gap-2 justify-end">
        <button onClick={onClose} className="px-4 py-2">Cancel</button>
        <Button disabled={!canArchive} onClick={() => onConfirm(target)}>Archive</Button>
      </div>
    </Dialog>
  );
}
