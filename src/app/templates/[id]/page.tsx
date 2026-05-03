import { TemplateEditor } from "./TemplateEditor";

export default async function TemplateEditPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return (
    <main className="max-w-2xl mx-auto p-6 space-y-8">
      <TemplateEditor templateId={id} />
    </main>
  );
}
