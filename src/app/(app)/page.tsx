import Link from "next/link";
import {
  AlertTriangle, ArrowRight, BarChart3, Building2, CheckCircle2, CircleDollarSign, Clock, FileStack, Handshake, Hourglass,
  LayoutDashboard, Loader, PieChart, PlusCircle, Receipt, ShoppingBag, ThumbsUp, TrendingUp, Wallet, XCircle,
} from "lucide-react";
import { requirePage } from "@/lib/auth";
import { dashboardData } from "@/lib/services/dashboard";
import { prisma } from "@/lib/db";
import { Card, CardHeader } from "@/components/ui/card";
import { PageHeader, StatCard, EmptyState } from "@/components/ui/misc";
import { LinkButton } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/badge";
import { Icon } from "@/components/ui/icon";
import { MonthlyChart, DonutChart, HBarChart, StackedConcernChart } from "@/components/charts/charts";
import { bdt, compactBdt, daysBetween, fmtDate, timeAgo } from "@/lib/format";
import { cn } from "@/lib/cn";

export const metadata = { title: "Dashboard" };

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ concern?: string; denied?: string }> }) {
  const sp = await searchParams;
  const user = await requirePage();
  const allConcerns = user.perms.has("request.viewAll");
  const concernId = allConcerns ? sp.concern || undefined : undefined;
  const d = await dashboardData(user, concernId);
  const concerns = allConcerns ? await prisma.concern.findMany({ where: { isActive: true }, orderBy: { name: "asc" }, select: { id: true, name: true } }) : [];
  const selected = concerns.find((c) => c.id === concernId);
  const c = d.counts;
  const hour = Number(new Date().toLocaleString("en-GB", { hour: "numeric", hour12: false, timeZone: "Asia/Dhaka" }));
  const greet = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const qs = concernId ? `&concern=${concernId}` : "";

  return (
    <div className="space-y-6">
      {sp.denied && (
        <div className="flex items-center gap-2 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800 ring-1 ring-inset ring-amber-200">
          <AlertTriangle className="size-4" /> You don’t have access to that page.
        </div>
      )}
      <PageHeader
        icon={LayoutDashboard}
        title={`${greet}, ${user.name.split(" ")[0]}`}
        description={selected ? `Showing ${selected.name} only` : allConcerns ? "Overview of administration across all concerns" : "Overview of your requests"}
        actions={
          <>
            {user.perms.has("request.create") && (
              <LinkButton href="/requests/new">
                <PlusCircle /> New Request
              </LinkButton>
            )}
            {user.perms.has("expense.manage") && (
              <LinkButton href="/expenses?new=1" variant="secondary">
                <Receipt /> Add Expense
              </LinkButton>
            )}
            {user.perms.has("vendor.manage") && (
              <LinkButton href="/vendors?new=1" variant="secondary">
                <Handshake /> Add Vendor
              </LinkButton>
            )}
            {user.perms.has("reports.view") && (
              <LinkButton href="/reports" variant="secondary">
                <BarChart3 /> View Reports
              </LinkButton>
            )}
          </>
        }
      />

      {concerns.length > 0 && (
        <div className="no-print -mt-2 flex gap-2 overflow-x-auto pb-1">
          <Link href="/" className={cn("shrink-0 rounded-full px-3.5 py-1.5 text-xs font-medium ring-1 ring-inset transition", !concernId ? "bg-neutral-950 text-white ring-neutral-950" : "bg-white text-neutral-600 ring-neutral-200 hover:ring-neutral-400")}>
            All concerns
          </Link>
          {concerns.map((x) => (
            <Link key={x.id} href={`/?concern=${x.id}`} className={cn("shrink-0 rounded-full px-3.5 py-1.5 text-xs font-medium ring-1 ring-inset transition", concernId === x.id ? "bg-neutral-950 text-white ring-neutral-950" : "bg-white text-neutral-600 ring-neutral-200 hover:ring-neutral-400")}>
              {x.name}
            </Link>
          ))}
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatCard dark label="Total Requests" value={d.total} icon={FileStack} href={`/requests?x=1${qs}`} hint="All time" />
        <StatCard label="Pending" value={c.SUBMITTED + c.UNDER_REVIEW + c.MORE_INFO_REQUIRED + c.ON_HOLD} icon={Hourglass} href={`/requests?status=pending${qs}`} hint={`${c.SUBMITTED} new · ${c.ON_HOLD} on hold`} />
        <StatCard label="Approved" value={c.APPROVED} icon={ThumbsUp} href={`/requests?status=APPROVED${qs}`} hint="Awaiting processing" />
        <StatCard label="Processing" value={c.PROCESSING} icon={Loader} href={`/requests?status=PROCESSING${qs}`} hint="Work in progress" />
        <StatCard label="Completed" value={c.COMPLETED} icon={CheckCircle2} href={`/requests?status=COMPLETED${qs}`} />
        <StatCard label="Rejected" value={c.REJECTED} icon={XCircle} href={`/requests?status=REJECTED${qs}`} />
        {d.showMoney ? (
          <>
            <StatCard label="Total Admin Expenses" value={compactBdt(d.totalExpense)} icon={CircleDollarSign} hint={bdt(d.totalExpense)} href="/expenses" />
            <StatCard label="This Month’s Expenses" value={compactBdt(d.monthExpense)} icon={TrendingUp} hint={d.pettyBalance !== null ? `Petty cash: ${bdt(d.pettyBalance, { decimals: false })}` : bdt(d.monthExpense)} href="/expenses" />
          </>
        ) : (
          <>
            <StatCard label="More Info Needed" value={c.MORE_INFO_REQUIRED} icon={AlertTriangle} href="/requests?status=MORE_INFO_REQUIRED" />
            <StatCard label="Cancelled" value={c.CANCELLED} icon={XCircle} href="/requests?status=CANCELLED" />
          </>
        )}
      </div>

      {d.stale.length > 0 && (
        <Card className="border-amber-200 bg-amber-50/60">
          <div className="flex items-center gap-2 border-b border-amber-200/70 px-5 py-3">
            <AlertTriangle className="size-4 text-amber-700" />
            <p className="text-sm font-semibold text-amber-900">
              {d.stale.length} request{d.stale.length > 1 ? "s" : ""} pending for more than {d.settings.pendingAlertDays} days
            </p>
            <Link href={`/requests?status=pending&sort=oldest${qs}`} className="ml-auto text-xs font-medium text-amber-900 hover:underline">
              View all
            </Link>
          </div>
          <ul className="divide-y divide-amber-200/60">
            {d.stale.map((r) => (
              <li key={r.id}>
                <Link href={`/requests/${r.id}`} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-5 py-2.5 text-sm hover:bg-amber-100/40">
                  <span className="font-mono text-xs font-semibold text-amber-950">{r.trackingId}</span>
                  <span className="min-w-0 flex-1 truncate text-amber-950">{r.title}</span>
                  <span className="text-xs text-amber-800">{r.concern.name}</span>
                  <StatusBadge status={r.status} />
                  <span className="rounded-full bg-amber-200/70 px-2 py-0.5 text-[11px] font-semibold text-amber-900">{daysBetween(r.createdAt)} days</span>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {d.showMoney && (
        <div className="grid gap-4 lg:grid-cols-3">
          <Card className="lg:col-span-2">
            <CardHeader icon={TrendingUp} title="Monthly Expense Overview" description="Last 12 months" />
            <div className="p-4">{d.monthly.some((m) => m.total > 0) ? <MonthlyChart data={d.monthly} /> : <EmptyState title="No expenses yet" />}</div>
          </Card>
          <Card>
            <CardHeader icon={PieChart} title="Request Status" description="Distribution of all requests" />
            <div className="p-5">{d.statusData.length ? <DonutChart data={d.statusData} /> : <EmptyState title="No requests yet" />}</div>
          </Card>
        </div>
      )}

      {d.showMoney ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader icon={Building2} title="Concern-wise Expenses" description="Total administrative spend per concern" />
            <div className="p-4">
              {d.concernRows.some((r) => r.spend > 0) ? (
                <HBarChart data={d.concernRows.map((r) => ({ name: r.name, value: r.spend })).sort((a, b) => b.value - a.value)} />
              ) : (
                <EmptyState title="No expenses recorded" />
              )}
            </div>
          </Card>
          <Card>
            <CardHeader icon={Receipt} title="Category-wise Expenses" description="Top administration heads by spend" />
            <div className="p-5">
              {d.byCategory.length ? (
                <DonutChart
                  money
                  valueLabel="Total"
                  data={[
                    ...d.byCategory.slice(0, 6).map((x) => ({ name: x.name, value: x.total })),
                    ...(d.byCategory.length > 6 ? [{ name: "Others", value: d.byCategory.slice(6).reduce((s, x) => s + x.total, 0) }] : []),
                  ]}
                />
              ) : (
                <EmptyState title="No expenses recorded" />
              )}
            </div>
          </Card>
        </div>
      ) : (
        <Card>
          <CardHeader icon={PieChart} title="My Request Status" />
          <div className="p-5">{d.statusData.length ? <DonutChart data={d.statusData} /> : <EmptyState title="You haven’t submitted any requests yet" action={<LinkButton href="/requests/new" size="sm"><PlusCircle /> New Request</LinkButton>} />}</div>
        </Card>
      )}

      {allConcerns && (
        <div className="grid gap-4 xl:grid-cols-5">
          <Card className="xl:col-span-2">
            <CardHeader icon={BarChart3} title="Concern-wise Request Comparison" />
            <div className="p-4">
              <StackedConcernChart data={d.concernRows.map((r) => ({ name: r.code, pending: r.pending, inProgress: r.inProgress, completed: r.completed }))} />
            </div>
          </Card>
          <Card className="xl:col-span-3">
            <CardHeader icon={Building2} title="Concern Overview" description="Click a concern to focus the dashboard on it" />
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-neutral-100 bg-neutral-50/70 text-left text-[11px] font-semibold uppercase tracking-wide text-neutral-500">
                    <th className="px-5 py-2.5">Concern</th>
                    <th className="px-3 py-2.5 text-right">Requests</th>
                    <th className="px-3 py-2.5 text-right">Pending</th>
                    <th className="px-3 py-2.5 text-right">In progress</th>
                    <th className="px-3 py-2.5 text-right">Completed</th>
                    {d.showMoney && <th className="px-5 py-2.5 text-right">Spend</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100">
                  {d.concernRows.map((r) => (
                    <tr key={r.id} className="group hover:bg-neutral-50">
                      <td className="px-5 py-3">
                        <Link href={`/?concern=${r.id}`} className="flex items-center gap-2.5 font-medium text-neutral-900">
                          <span className="grid size-7 place-items-center rounded-lg bg-neutral-100 text-[10px] font-bold text-neutral-700 group-hover:bg-neutral-950 group-hover:text-white">{r.code}</span>
                          {r.name}
                        </Link>
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums">
                        <Link href={`/requests?concern=${r.id}`} className="hover:underline">{r.requests}</Link>
                      </td>
                      <td className={cn("px-3 py-3 text-right tabular-nums", r.pending > 0 && "font-semibold text-neutral-950")}>{r.pending}</td>
                      <td className="px-3 py-3 text-right tabular-nums">{r.inProgress}</td>
                      <td className="px-3 py-3 text-right tabular-nums">{r.completed}</td>
                      {d.showMoney && <td className="whitespace-nowrap px-5 py-3 text-right font-medium tabular-nums">{bdt(r.spend, { decimals: false })}</td>}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <CardHeader icon={Clock} title="Recent Request Activity" description="Latest submitted, approved and completed requests" action={<Link href="/requests" className="flex items-center gap-1 text-xs font-medium text-neutral-500 hover:text-neutral-900">All requests <ArrowRight className="size-3" /></Link>} />
          {d.recent.length ? (
            <ul className="divide-y divide-neutral-100">
              {d.recent.map((r) => (
                <li key={r.id}>
                  <Link href={`/requests/${r.id}`} className="flex items-center gap-3 px-5 py-3 hover:bg-neutral-50">
                    <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-neutral-100 text-neutral-700">
                      <Icon name={r.category.icon} className="size-4" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-neutral-900">{r.title}</span>
                      <span className="block truncate text-xs text-neutral-500">
                        <span className="font-mono">{r.trackingId}</span> · {r.concern.name} · {r.requester.name}
                      </span>
                    </span>
                    <span className="hidden text-right sm:block">
                      <StatusBadge status={r.status} />
                      <span className="mt-1 block text-[11px] text-neutral-400">{timeAgo(r.updatedAt)}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState title="No requests yet" message="Requests submitted by any concern will appear here." />
          )}
        </Card>
        <Card className="lg:col-span-2">
          {d.showMoney ? (
            <>
              <CardHeader icon={ShoppingBag} title="Recent Purchases & Expenses" action={<Link href="/expenses" className="flex items-center gap-1 text-xs font-medium text-neutral-500 hover:text-neutral-900">All <ArrowRight className="size-3" /></Link>} />
              {d.recentExpenses.length ? (
                <ul className="divide-y divide-neutral-100">
                  {(d.recentExpenses as unknown as { id: string; description: string; amount: number; expenseDate: Date; concern: { name: string }; vendor: { name: string } | null; category: { name: string } }[]).map((e) => (
                    <li key={e.id} className="flex items-center gap-3 px-5 py-3">
                      <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-neutral-950 text-white">
                        <Wallet className="size-4" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium">{e.description}</span>
                        <span className="block truncate text-xs text-neutral-500">
                          {e.concern.name} · {e.vendor?.name ?? e.category.name} · {fmtDate(e.expenseDate)}
                        </span>
                      </span>
                      <span className="text-sm font-semibold tabular-nums">{bdt(e.amount, { decimals: false })}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <EmptyState title="No expenses yet" />
              )}
            </>
          ) : (
            <>
              <CardHeader icon={Hourglass} title="Needs your attention" />
              <PendingForExecutive userId={user.id} />
            </>
          )}
        </Card>
      </div>
    </div>
  );
}

async function PendingForExecutive({ userId }: { userId: string }) {
  const rows = await prisma.request.findMany({ where: { requesterId: userId, status: "MORE_INFO_REQUIRED" }, take: 5, orderBy: { updatedAt: "desc" } });
  if (!rows.length) return <EmptyState icon={CheckCircle2} title="Nothing needs your action" message="We’ll notify you when a reviewer needs more information." />;
  return (
    <ul className="divide-y divide-neutral-100">
      {rows.map((r) => (
        <li key={r.id}>
          <Link href={`/requests/${r.id}`} className="flex items-center gap-3 px-5 py-3 hover:bg-neutral-50">
            <AlertTriangle className="size-4 text-amber-600" />
            <span className="min-w-0 flex-1 truncate text-sm font-medium">{r.title}</span>
            <span className="font-mono text-xs text-neutral-500">{r.trackingId}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
