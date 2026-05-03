"use client";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { createClient } from "@/lib/supabase/browser";
import { listTrips, archiveTrip } from "@/data/trips";
import { queryKeys } from "@/lib/query-keys";

function formatDates(from: string | null, to: string | null) {
  if (!from && !to) return "";
  if (from && to) return `${from} → ${to}`;
  return from ?? to ?? "";
}

export function TripList() {
  const supabase = createClient();
  const qc = useQueryClient();

  const { data = [] } = useQuery({
    queryKey: queryKeys.trips,
    queryFn: () => listTrips(supabase),
  });

  const archive = useMutation({
    mutationFn: (id: string) => archiveTrip(supabase, id),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.trips }),
  });

  return (
    <section className="space-y-4">
      <Link
        href="/trips/new"
        className="inline-block px-4 py-2 rounded bg-emerald-600 text-white hover:bg-emerald-700"
      >
        + New trip
      </Link>
      <ul className="divide-y border rounded">
        {data.length === 0 && (
          <li className="px-3 py-2 text-zinc-500 text-sm">No trips yet</li>
        )}
        {data.map((t) => (
          <li key={t.id} className="flex items-center gap-2 px-3 py-2">
            <Link href={`/trips/${t.id}`} className="flex-1 hover:underline">
              <div>{t.name}</div>
              <div className="text-xs text-zinc-500">{formatDates(t.date_from, t.date_to)}</div>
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
