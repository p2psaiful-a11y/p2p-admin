import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { Activity, Lock } from "lucide-react";
import { requirePage } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { Card } from "@/components/ui/card";
import { PageHeader, Pagination, EmptyState } from "@/components/ui/misc";
import { Input, Select } from "@/components/ui/field";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { fmtDateTime, parseDhakaDate } from "@/lib/format";

export const metadata = { title: "Activity Log" };

export default async function ActivityPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  await requirePage("audit.view");
  const where: Prisma.ActivityLogWhereInput[] = [];
  if (sp.q) where.push({ description: { contains: sp.q, mode: "insensitive" } });
  if (sp.user) where.push({ userId: sp.user });
  if (sp.entity) where.push({ entityType: sp.entity });
  if (sp.action) where.push({ action: sp.action });
  if (sp.from && /^\d{4}-\d{2}-\d{2}$/.test(sp.from)) where.push({ createdAt: { gte: parseDhakaDate(sp.from) } });
  if (sp.to && /^\d{4}-\d{2}-\d{2}$/.test(sp.to)) where.push({ createdAt: { lte: parseDhakaDate(sp.to, true) } });
  const page = Math.max(1, Number(sp.page) || 1);
  const [rows, total, users, entities, actions] = await Promise.all([
    prisma.activityLog.findMany({ where: { AND: where }, orderBy: { createdAt: "desc" }, skip: (page - 1) * 30, take: 30, include: { user: { select: { name: true } } } }),
    prisma.activityLog.count({ where: { AND: where } }),
    prisma.user.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
    prisma.activityLog.findMany({ distinct: ["entityType"], select: { entityType: true } }),
    prisma.activityLog.findMany({ distinct: ["action"], select: { action: true } }),
  ]);
  const qs = (p: number) => {
    const u = new URLSearchParams(Object.entries(sp).filter(([, v]) => v) as [string, string][]);
    u.set("page", String(p));
    return `/activity?${u.toString()}`;
  };
  return (
    <>
      <PageHeader icon={Activity} title="Activity Log" description="Complete, tamper-proof history of who did what and when" />
      <div className="mb-4 flex items-center gap-2 rounded-xl bg-white px-4 py-3 text-sm text-neutral-600 ring-1 ring-inset ring-neutral-200">
        <Lock className="size-4" /> History records are append-only. The database blocks any edit or deletion of these entries.
      </div>
      <Card>
        <form action="/activity" className="no-print flex flex-wrap gap-2 border-b border-neutral-100 p-4 [&>*]:min-w-[140px] [&>*]:flex-1">
          <Input name="q" defaultValue={sp.q} placeholder="Search description" className="h-9 min-w-[220px]! flex-[2]!" />
          <Select name="user" defaultValue={sp.user ?? ""} className="h-9">
            <option value="">All users</option>
            {users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
          </Select>
          <Select name="entity" defaultValue={sp.entity ?? ""} className="h-9">
            <option value="">All records</option>
            {entities.map((e) => <option key={e.entityType}>{e.entityType}</option>)}
          </Select>
          <Select name="action" defaultValue={sp.action ?? ""} className="h-9">
            <option value="">All actions</option>
            {actions.map((e) => <option key={e.action}>{e.action}</option>)}
          </Select>
          <Input type="date" name="from" defaultValue={sp.from} className="h-9" aria-label="From" />
          <Input type="date" name="to" defaultValue={sp.to} className="h-9" aria-label="To" />
          <Button size="sm" className="h-9 min-w-0! flex-none!">Go</Button>
        </form>
        {rows.length === 0 ? (
          <EmptyState title="No activity found" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-neutral-100 bg-neutral-50/70 text-left text-[11px] font-semibold uppercase tracking-wide text-neutral-500">
                  <th className="px-5 py-2.5">When</th>
                  <th className="px-3 py-2.5">User</th>
                  <th className="px-3 py-2.5">Action</th>
                  <th className="px-3 py-2.5">Details</th>
                  <th className="hidden px-5 py-2.5 lg:table-cell">IP</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100">
                {rows.map((a) => (
                  <tr key={a.id} className="hover:bg-neutral-50">
                    <td className="whitespace-nowrap px-5 py-2.5 text-neutral-500">{fmtDateTime(a.createdAt)}</td>
                    <td className="whitespace-nowrap px-3 py-2.5 font-medium">{a.user?.name ?? "System"}</td>
                    <td className="px-3 py-2.5"><Badge>{a.action.replace(/_/g, " ").toLowerCase()}</Badge></td>
                    <td className="px-3 py-2.5">
                      {a.entityType === "Request" && a.entityId ? <Link href={`/requests/${a.entityId}`} className="hover:underline">{a.description}</Link> : a.description}
                      <span className="ml-2 text-xs text-neutral-400">{a.entityType}</span>
                    </td>
                    <td className="hidden px-5 py-2.5 font-mono text-xs text-neutral-400 lg:table-cell">{a.ip ?? ""}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pagination page={page} pages={Math.max(1, Math.ceil(total / 30))} total={total} makeHref={qs} />
      </Card>
    </>
  );
}
