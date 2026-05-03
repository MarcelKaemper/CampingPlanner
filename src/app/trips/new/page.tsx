import { NewTripFlow } from "./NewTripFlow";

export default function NewTripPage() {
  return (
    <main className="max-w-2xl mx-auto p-6 space-y-8">
      <h1 className="text-3xl font-bold">New trip</h1>
      <NewTripFlow />
    </main>
  );
}
