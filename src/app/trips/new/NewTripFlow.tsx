"use client";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/browser";
import {
  createTrip,
  createTripFromTemplate,
  createTripFromTrip,
  listTrips,
} from "@/data/trips";
import { listTemplates } from "@/data/templates";
import { queryKeys } from "@/lib/query-keys";
import { Input } from "@/components/Input";
import { Button } from "@/components/Button";

type Source = "blank" | "template" | "trip";

export function NewTripFlow() {
  const supabase = createClient();
  const router = useRouter();
  const [source, setSource] = useState<Source>("blank");
  const [sourceId, setSourceId] = useState("");
  const [name, setName] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");

  const { data: templates = [] } = useQuery({
    queryKey: queryKeys.templates,
    queryFn: () => listTemplates(supabase),
  });
  const { data: trips = [] } = useQuery({
    queryKey: queryKeys.trips,
    queryFn: () => listTrips(supabase),
  });

  const create = useMutation({
    mutationFn: async () => {
      const from = dateFrom || null;
      const to = dateTo || null;
      if (source === "blank") {
        const t = await createTrip(supabase, { name, date_from: from, date_to: to });
        return t.id;
      }
      if (source === "template") {
        return createTripFromTemplate(supabase, sourceId, name, from, to);
      }
      return createTripFromTrip(supabase, sourceId, name, from, to);
    },
    onSuccess: (id) => router.push(`/trips/${id}`),
  });

  const sourceValid =
    source === "blank" ? true : sourceId.length > 0;
  const canSubmit = name.trim().length > 0 && sourceValid && !create.isPending;

  return (
    <form
      onSubmit={(e) => { e.preventDefault(); if (canSubmit) create.mutate(); }}
      className="space-y-4"
    >
      <div className="space-y-2">
        <label className="block text-sm font-medium">Start from</label>
        <div className="flex gap-2">
          {(["blank", "template", "trip"] as const).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => { setSource(s); setSourceId(""); }}
              className={`px-3 py-1.5 rounded border ${
                source === s ? "bg-emerald-600 text-white border-emerald-600" : "border-zinc-300"
              }`}
            >
              {s === "blank" ? "Blank" : s === "template" ? "Template" : "Past trip"}
            </button>
          ))}
        </div>
      </div>

      {source === "template" && (
        <select
          className="w-full border rounded px-3 py-2"
          value={sourceId}
          onChange={(e) => setSourceId(e.target.value)}
        >
          <option value="">Pick a template…</option>
          {templates.map((t) => (
            <option key={t.id} value={t.id}>{t.name}</option>
          ))}
        </select>
      )}
      {source === "trip" && (
        <select
          className="w-full border rounded px-3 py-2"
          value={sourceId}
          onChange={(e) => setSourceId(e.target.value)}
        >
          <option value="">Pick a trip…</option>
          {trips.map((t) => (
            <option key={t.id} value={t.id}>{t.name}</option>
          ))}
        </select>
      )}

      <Input placeholder="Trip name" value={name} onChange={(e) => setName(e.target.value)} />
      <div className="flex gap-2">
        <Input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
        <Input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
      </div>
      <Button type="submit" disabled={!canSubmit}>Create trip</Button>
    </form>
  );
}
