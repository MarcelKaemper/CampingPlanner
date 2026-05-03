import { TripList } from "./TripList";

export default function TripsPage() {
  return (
    <main className="max-w-2xl mx-auto p-6 space-y-8">
      <h1 className="text-3xl font-bold">Trips</h1>
      <TripList />
    </main>
  );
}
