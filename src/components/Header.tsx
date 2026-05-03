"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/browser";

export function Header() {
  const pathname = usePathname();
  const router = useRouter();
  if (pathname === "/login") return null;

  async function signOut() {
    await createClient().auth.signOut();
    router.push("/login");
    router.refresh();
  }
  return (
    <header className="border-b border-zinc-200 bg-white">
      <nav className="max-w-2xl mx-auto px-6 py-3 flex items-center gap-4 text-sm">
        <Link href="/trips" className="font-medium">Trips</Link>
        <Link href="/templates">Templates</Link>
        <Link href="/library">Library</Link>
        <button onClick={signOut} className="ml-auto text-zinc-600 hover:text-zinc-900">
          Sign out
        </button>
      </nav>
    </header>
  );
}
