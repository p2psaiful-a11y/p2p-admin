import Link from "next/link";
import type { Prisma, RequestStatus } from "@prisma/client";
import { Inbox, PlusCircle, AlertTriangle } from "lucide-react";
import { requirePage } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { requestScope } from "@/lib/services/requests";
import { Card } from "@/components/ui/card";
import { PageHeader, Pagination, EmptyState } from "@/components/ui/misc";
import { LinkButton } from "@/components/ui/button";
import { StatusBadge, PriorityBadge } from "@/components/ui/badge";
import { Icon } from "@/components/ui/icon";
import { RequestFilters, SortSelect } from "@/components/requests/filters";
import { OPEN_STATUSES, PENDING_STATUSES, STATUS_ORDER } from "@/lib/status";
import { bdt, daysBetween, fmtDate, parseDhakaDate } from "@/lib/format";
import { getSettings } from "@/lib/settings";
import { cn } from "@/lib/cn";

export const metadata = { title: "All Requests" };
const PAGE = 15;

type SP = Record<string, string | undefined>;

export default async function RequestsPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const user = await requirePage();
  const settings = await getSettings();
  const where: Prisma.RequestWhereInput[] = [requestScope(user)];
  if (sp.q) where.push({ OR: [{ trackingId: { contains: sp.q, mode: "insensitive" } }, { title: { contains: sp.q, mode: "insensitive" } }, { description: { contains: sp.q, mode: "insensitive" } }] });
  if (sp.status === "pending") where.push({ status: { in: PENDING_STATUSES } });
  else if (sp.status === "open") where.push({ status: { in: OPEN_STATUSES } });
  else if (sp.status && STATUS_ORDER.includes(sp.status as RequestStatus)) where.push({ status: sp.status as RequestStatus });
  if (sp.concern) where.push({ concernId: sp.concern });
  if (sp.category) where.push({ categoryId: sp.category });
  if (sp.priority && ["LOW", "NORMAL", "HIGH", "URGENT"].includes(sp.priority)) where.push({ priority: sp.priority as "LOW" });
  if (sp.mine) where.push({ requesterId: user.id });
  if (sp.assigned) where.push({ assignedToId: user.id });
  if (sp.from && /^\d{4}-\d{2}-\d{2}$/.test(sp.from)) where.push({ createdAt: { gte: parseDhakaDate(sp.from) } });
  if (sp.to && /^\d{4}-\d{2}-\d{2}$/.test(sp.to)) where.push({ createdAt: { lte: parseDhakaDate(sp.to, true) } });

  const orderBy: Prisma.RequestOrderByWithRelationInput[] =
    sp.sort === "oldest" ? [{ createdAt: "asc" }] : sp.sort === "budget" ? [{ estimatedBudget: "desc" }] : sp.sort === "required" ? [{ requiredDate: { sort: "asc", nulls: "last" } }] : sp.sort === "priority" ? [{ priority: "desc" }, { createdAt: "desc" }] : sp.sort === "updated" ? [{ updatedAt: "desc" }] : [{ createdAt: "desc" }];
  const page = Math.max(1, Number(sp.page) || 1);
  const [total, rows, concerns, categories] = await Promise.all([
    prisma.request.count({ where: { AND: where } }),
    prisma.request.findMany({
      where: { AND: where },
      orderBy,
      skip: (page - 1) * PAGE,
      take: PAGE,
      include: { concern: { select: { name: true, code: true } }, category: { select: { name: true, icon: true, code: true } }, requester: { select: { name: true } } },
    }),
    prisma.concern.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
    prisma.category.findMany({ orderBy: { sortOrder: "asc" }, select: { id: true, name: true, code: true } }),
  ]);
  const pages = Math.max(1, Math.ceil(total / PAGE));
  const qs = (p: number) => {
    const u = new URLSearchParams(Object.entries(sp).filter(([, v]) => v) as [string, string][]);
    u.set("page", String(p));
    return `/requests?${u.toString()}`;
  };
  const staleCut = settings.pendingAlertDays;

  return (
    <>
      <PageHeader
        icon={Inbox}
        title={user.perms.has("request.viewAll") ? "All Requests" : "My Requests"}
        description={user.perms.has("request.viewAll") ? "Requirements submitted by every concern" : "Requests you submitted or that are assigned to you"}
        actions={
          <>
            <SortSelect />
            {user.perms.has("request.create") && (
              <LinkButton href="/requests/new">
                <PlusCircle /> New Request
              </LinkButton>
            )}
          </>
        }
      />
      <Card>
        <RequestFilters concerns={concerns} categories={categories} showConcern={user.perms.has("request.viewAll") || user.perms.has("request.viewConcern")} />
        {rows.length === 0 ? (
          <EmptyState title="No requests found" message="Try changing the filters, or submit a new requirement." action={user.perms.has("request.create") ? <LinkButton href="/requests/new" size="sm"><PlusCircle /> New Request</LinkButton> : undefined} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-neutral-100 bg-neutral-50/70 text-left text-[11px] font-semibold uppercase tracking-wide text-neutral-500">
                  <th className="px-5 py-2.5">Request</th>
                  <th className="hidden px-3 py-2.5 md:table-cell">Concern</th>
                  <th className="hidden px-3 py-2.5 lg:table-cell">Requested by</th>
                  <th className="hidden px-3 py-2.5 sm:table-cell">Priority</th>
                  <th className="px-3 py-2.5 text-right">Budget</th>
                  <th className="hidden px-3 py-2.5 lg:table-cell">Required by</th>
                  <th className="px-5 py-2.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100">
                {rows.map((r) => {
                  const age = daysBetween(r.createdAt);
                  const stale = PENDING_STATUSES.includes(r.status) && age > staleCut;
                  const overdue = r.requiredDate && OPEN_STATUSES.includes(r.status) && r.requiredDate < new Date();
                  return (
                    <tr key={r.id} className={cn("group transition-colors hover:bg-neutral-50", stale && "bg-amber-50/50 hover:bg-amber-50")}>
                      <td className="px-5 py-3">
                        <Link href={`/requests/${r.id}`} className="flex items-center gap-3">
                          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-neutral-100 text-neutral-700 group-hover:bg-neutral-950 group-hover:text-white">
                            <Icon name={r.category.icon} className="size-4" />
                          </span>
                          <span className="min-w-0">
                            <span className="block max-w-[340px] truncate font-medium text-neutral-900">{r.title}</span>
                            <span className="block truncate text-xs text-neutral-500">
                              <span className="font-mono">{r.trackingId}</span> · {r.category.name} · {fmtDate(r.createdAt)}
                            </span>
                          </span>
                        </Link>
                      </td>
                      <td className="hidden px-3 py-3 md:table-cell">{r.concern.name}</td>
                      <td className="hidden px-3 py-3 lg:table-cell">{r.requester.name}</td>
                      <td className="hidden px-3 py-3 sm:table-cell"><PriorityBadge priority={r.priority} /></td>
                      <td className="whitespace-nowrap px-3 py-3 text-right font-medium tabular-nums">{bdt(r.approvedBudget ?? r.estimatedBudget, { decimals: false })}</td>
                      <td className={cn("hidden whitespace-nowrap px-3 py-3 lg:table-cell", overdue && "font-medium text-red-600")}>{fmtDate(r.requiredDate)}{overdue && " · overdue"}</td>
                      <td className="px-5 py-3">
                        <div className="flex items-center gap-2">
                          <StatusBadge status={r.status} />
                          {stale && (
                            <span title={`Pending for ${age} days`} className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700">
                              <AlertTriangle className="size-3" /> {age}d
                            </span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <Pagination page={page} pages={pages} total={total} makeHref={qs} />
      </Card>
    </>
  );
}
