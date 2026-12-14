import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, CheckCircle2, CircleDollarSign, FileStack, Hourglass, PlusCircle } from "lucide-react";
import { requirePage } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { requestScope } from "@/lib/services/requests";
import { Card, CardHeader } from "@/components/ui/card";
import { PageHeader, StatCard, EmptyState } from "@/components/ui/misc";
import { LinkButton } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/badge";
import { Icon } from "@/components/ui/icon";
import { CATEGORY_BY_SLUG } from "@/lib/categories";
import { PENDING_STATUSES } from "@/lib/status";
import { bdt, compactBdt, fmtDate } from "@/lib/format";
import type { Permission } from "@/lib/permissions";

const MODULE_PERM: Record<string, Permission> = {
  "/transport": "transport.view",
  "/inventory": "inventory.view",
  "/expenses": "expense.view",
  "/vendors": "vendor.view",
};

export default async function CategoryPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const user = await requirePage();
  const cat = await prisma.category.findUnique({ where: { slug } });
  if (!cat) notFound();
  const def = CATEGORY_BY_SLUG[slug];
  const scope = { AND: [requestScope(user), { categoryId: cat.id }] };
  const [total, pending, done, rows, spend] = await Promise.all([
    prisma.request.count({ where: scope }),
    prisma.request.count({ where: { AND: [scope, { status: { in: PENDING_STATUSES } }] } }),
    prisma.request.count({ where: { AND: [scope, { status: "COMPLETED" }] } }),
    prisma.request.findMany({ where: scope, orderBy: { createdAt: "desc" }, take: 12, include: { concern: true, requester: { select: { name: true } } } }),
    user.perms.has("expense.view") ? prisma.expense.aggregate({ where: { categoryId: cat.id }, _sum: { amount: true } }) : null,
  ]);
  const mod = def?.module;
  const modPerm = mod ? MODULE_PERM[mod.href.split("?")[0]!] : undefined;
  const modAllowed = mod && (!modPerm || user.perms.has(modPerm) || (mod.href.startsWith("/expenses") && (user.perms.has("records.view") || user.perms.has("pettycash.view"))));
  return (
    <>
      <PageHeader
        icon={({ className }) => <Icon name={cat.icon} className={className} />}
        title={`${cat.code}. ${cat.name}`}
        description={cat.description ?? undefined}
        back={{ href: "/categories", label: "All categories" }}
        actions={
          <>
            {modAllowed && (
              <LinkButton href={mod!.href} variant="secondary">
                {mod!.label} <ArrowRight />
              </LinkButton>
            )}
            {user.perms.has("request.create") && (
              <LinkButton href={`/requests/new?category=${slug}`}>
                <PlusCircle /> New {cat.name.split(" ")[0]} request
              </LinkButton>
            )}
          </>
        }
      />
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard dark label="Requests" value={total} icon={FileStack} href={`/requests?category=${cat.id}`} />
        <StatCard label="Pending" value={pending} icon={Hourglass} href={`/requests?category=${cat.id}&status=pending`} />
        <StatCard label="Completed" value={done} icon={CheckCircle2} href={`/requests?category=${cat.id}&status=COMPLETED`} />
        {spend ? <StatCard label="Total spend" value={compactBdt(spend._sum.amount)} hint={bdt(spend._sum.amount)} icon={CircleDollarSign} /> : <StatCard label="Category" value={cat.code} icon={FileStack} />}
      </div>
      <Card>
        <CardHeader title="Recent requests" action={<Link href={`/requests?category=${cat.id}`} className="flex items-center gap-1 text-xs font-medium text-neutral-500 hover:text-neutral-900">View all <ArrowRight className="size-3" /></Link>} />
        {rows.length === 0 ? (
          <EmptyState title="No requests in this category yet" action={user.perms.has("request.create") ? <LinkButton size="sm" href={`/requests/new?category=${slug}`}><PlusCircle /> New request</LinkButton> : undefined} />
        ) : (
          <ul className="divide-y divide-neutral-100">
            {rows.map((r) => (
              <li key={r.id}>
                <Link href={`/requests/${r.id}`} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3 hover:bg-neutral-50">
                  <span className="font-mono text-xs text-neutral-500">{r.trackingId}</span>
                  <span className="min-w-0 flex-1 truncate text-sm font-medium">{r.title}</span>
                  <span className="text-xs text-neutral-500">{r.concern.name} · {r.requester.name} · {fmtDate(r.createdAt)}</span>
                  <span className="w-24 text-right text-sm tabular-nums">{bdt(r.estimatedBudget, { decimals: false })}</span>
                  <StatusBadge status={r.status} />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
