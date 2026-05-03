import { TemplateList } from "./TemplateList";

export default function TemplatesPage() {
  return (
    <main className="max-w-2xl mx-auto p-6 space-y-8">
      <h1 className="text-3xl font-bold">Templates</h1>
      <TemplateList />
    </main>
  );
}
