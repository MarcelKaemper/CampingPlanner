import { CategoryList } from "./CategoryList";
import { ItemList } from "./ItemList";

export default function LibraryPage() {
  return (
    <main className="max-w-2xl mx-auto p-6 space-y-8">
      <h1 className="text-3xl font-bold">Library</h1>
      <CategoryList />
      <ItemList />
    </main>
  );
}
