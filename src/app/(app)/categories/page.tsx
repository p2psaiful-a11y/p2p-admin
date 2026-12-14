import Link from "next/link";
import { ArrowUpRight, LayoutGrid } from "lucide-react";
import { requirePage } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { requestScope } from "@/lib/services/requests";
import { PageHeader } from "@/components/ui/misc";
import { Icon } from "@/components/ui/icon";
import { PENDING_STATUSES } from "@/lib/status";
import { compactBdt } from "@/lib/format";

export const metadata = { title: "Administration Categories" };

export default async function CategoriesPage() {
  const user = await requirePage();
  const showMoney = user.perms.has("expense.view");
  const [cats, counts, pending, spend] = await Promise.all([
    prisma.category.findMany({ where: { isActive: true }, orderBy: { sortOrder: "asc" } }),
    prisma.request.groupBy({ by: ["categoryId"], where: requestScope(user), _count: true }),
    prisma.request.groupBy({ by: ["categoryId"], where: { AND: [requestScope(user), { status: { in: PENDING_STATUSES } }] }, _count: true }),
    showMoney ? prisma.expense.groupBy({ by: ["categoryId"], _sum: { amount: true } }) : Promise.resolve([]),
  ]);
  return (
    <>
      <PageHeader icon={LayoutGrid} title="Administration Categories" description="The 16 administration heads. Open one to see its requests, records and spend." />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cats.map((c) => {
          const n = counts.find((x) => x.categoryId === c.id)?._count ?? 0;
          const p = pending.find((x) => x.categoryId === c.id)?._count ?? 0;
          const s = Number(spend.find((x) => x.categoryId === c.id)?._sum.amount ?? 0);
          return (
            <Link key={c.id} href={`/categories/${c.slug}`} className="group flex flex-col rounded-2xl border border-neutral-200/80 bg-white p-5 shadow-card transition hover:-translate-y-0.5 hover:border-neutral-900 hover:shadow-md">
              <div className="flex items-start justify-between">
                <span className="grid size-11 place-items-center rounded-xl bg-neutral-100 text-neutral-800 transition group-hover:bg-neutral-950 group-hover:text-white">
                  <Icon name={c.icon} className="size-5" />
                </span>
                <span className="text-xs font-semibold text-neutral-300">{c.code}</span>
              </div>
              <p className="mt-4 font-semibold text-neutral-900">{c.name}</p>
              <p className="mt-1 line-clamp-2 text-xs text-neutral-500">{c.description}</p>
              <div className="mt-4 flex items-center gap-4 border-t border-neutral-100 pt-3 text-xs text-neutral-500">
                <span><b className="text-neutral-900">{n}</b> requests</span>
                {p > 0 && <span><b className="text-neutral-900">{p}</b> pending</span>}
                {showMoney && s > 0 && <span className="ml-auto font-medium text-neutral-900">{compactBdt(s)}</span>}
                <ArrowUpRight className={`size-4 text-neutral-300 group-hover:text-neutral-900 ${showMoney && s > 0 ? "" : "ml-auto"}`} />
              </div>
            </Link>
          );
        })}
      </div>
    </>
  );
}
