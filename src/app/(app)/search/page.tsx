import Link from "next/link";
import { Search } from "lucide-react";
import { requirePage } from "@/lib/auth";
import { globalSearch } from "@/lib/services/search";
import { Card } from "@/components/ui/card";
import { PageHeader, EmptyState } from "@/components/ui/misc";

export const metadata = { title: "Search" };

export default async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q = "" } = await searchParams;
  const user = await requirePage();
  const hits = await globalSearch(user, q.trim(), 25);
  const groups = [...new Set(hits.map((h) => h.type))];
  return (
    <>
      <PageHeader icon={Search} title={`Search results`} description={q ? `${hits.length} result${hits.length === 1 ? "" : "s"} for “${q}”` : "Type in the search bar above"} />
      {hits.length === 0 ? (
        <Card><EmptyState icon={Search} title="Nothing found" message="Try a tracking ID (e.g. P2P-ADM-2026-0001), a title, vendor or vehicle number." /></Card>
      ) : (
        <div className="space-y-6">
          {groups.map((g) => (
            <Card key={g}>
              <p className="border-b border-neutral-100 px-5 py-3 text-xs font-semibold uppercase tracking-wide text-neutral-500">{g}</p>
              <ul className="divide-y divide-neutral-100">
                {hits.filter((h) => h.type === g).map((h, i) => (
                  <li key={i}>
                    <Link href={h.href} className="block px-5 py-3 hover:bg-neutral-50">
                      <span className="block text-sm font-medium">{h.title}</span>
                      <span className="block text-xs text-neutral-500">{h.subtitle}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
          ))}
        </div>
      )}
    </>
  );
}
