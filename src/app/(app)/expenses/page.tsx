import type { Prisma } from "@prisma/client";
import Link from "next/link";
import { CalendarDays, CircleDollarSign, Lightbulb, Receipt, Smartphone, Wallet, AlertTriangle } from "lucide-react";
import { requirePage } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { Card } from "@/components/ui/card";
import { PageHeader, Pagination, StatCard, Tabs, EmptyState } from "@/components/ui/misc";
import { PayBadge } from "@/components/ui/badge";
import { Input, Select } from "@/components/ui/field";
import { Button, LinkButton } from "@/components/ui/button";
import { AddExpenseButton, ExpenseRowActions, PettyCashTools, PettyCashTable, AddBillButton, BillsTable, AddSimButton, SimTable } from "@/components/modules/expenses";
import { bdt, compactBdt, dhakaMonthStart, dhakaNow, fmtDate, parseDhakaDate } from "@/lib/format";
import { pettyCashBalance } from "@/lib/services/ledger";
import { getSettings } from "@/lib/settings";

export const metadata = { title: "Expenses & Petty Cash" };
const PAGE = 20;

export default async function ExpensesPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const user = await requirePage();
  const can = (p: Parameters<typeof user.perms.has>[0]) => user.perms.has(p);
  const tabs = [
    can("expense.view") && { key: "expenses", label: "Expenses", icon: Receipt, href: "/expenses" },
    can("pettycash.view") && { key: "petty-cash", label: "Petty Cash", icon: Wallet, href: "/expenses?tab=petty-cash" },
    can("records.view") && { key: "utilities", label: "Utility Bills", icon: Lightbulb, href: "/expenses?tab=utilities" },
    can("records.view") && { key: "sim", label: "SIM / Mobile", icon: Smartphone, href: "/expenses?tab=sim" },
  ].filter(Boolean) as { key: string; label: string; icon: typeof Receipt; href: string }[];
  if (!tabs.length) {
    const { redirect } = await import("next/navigation");
    redirect("/?denied=1");
  }
  const tab = tabs.some((t) => t.key === sp.tab) ? sp.tab! : tabs[0]!.key;
  const [concerns, categories, vendors] = await Promise.all([
    prisma.concern.findMany({ where: { isActive: true }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
    prisma.category.findMany({ orderBy: { sortOrder: "asc" }, select: { id: true, name: true } }),
    prisma.vendor.findMany({ where: { status: "ACTIVE" }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
  ]);

  let body: React.ReactNode = null;
  let actions: React.ReactNode = null;

  if (tab === "expenses") {
    const where: Prisma.ExpenseWhereInput[] = [];
    if (sp.q) where.push({ OR: [{ description: { contains: sp.q, mode: "insensitive" } }, { refNo: { contains: sp.q, mode: "insensitive" } }, { request: { trackingId: { contains: sp.q, mode: "insensitive" } } }] });
    if (sp.concern) where.push({ concernId: sp.concern });
    if (sp.category) where.push({ categoryId: sp.category });
    if (sp.vendor) where.push({ vendorId: sp.vendor });
    if (sp.pay && ["PAID", "UNPAID", "PARTIAL"].includes(sp.pay)) where.push({ paymentStatus: sp.pay as "PAID" });
    if (sp.from && /^\d{4}-\d{2}-\d{2}$/.test(sp.from)) where.push({ expenseDate: { gte: parseDhakaDate(sp.from) } });
    if (sp.to && /^\d{4}-\d{2}-\d{2}$/.test(sp.to)) where.push({ expenseDate: { lte: parseDhakaDate(sp.to, true) } });
    const w = { AND: where };
    const page = Math.max(1, Number(sp.page) || 1);
    const { year, month0 } = dhakaNow();
    const [total, agg, rows, month, unpaid, reqLinked] = await Promise.all([
      prisma.expense.count({ where: w }),
      prisma.expense.aggregate({ where: w, _sum: { amount: true } }),
      prisma.expense.findMany({
        where: w,
        orderBy: [{ expenseDate: "desc" }, { createdAt: "desc" }],
        skip: (page - 1) * PAGE,
        take: PAGE,
        include: { concern: true, category: true, vendor: true, request: { select: { id: true, trackingId: true, estimatedBudget: true, approvedBudget: true } }, createdBy: { select: { name: true } }, fuelRecord: { select: { id: true } }, maintenance: { select: { id: true } }, utilityBill: { select: { id: true } }, pettyCashTxn: { select: { id: true } }, purchase: { select: { id: true } } },
      }),
      prisma.expense.aggregate({ where: { expenseDate: { gte: dhakaMonthStart(year, month0) } }, _sum: { amount: true } }),
      prisma.expense.aggregate({ where: { paymentStatus: { not: "PAID" } }, _sum: { amount: true }, _count: true }),
      prisma.expense.aggregate({ where: { requestId: { not: null } }, _sum: { amount: true } }),
    ]);
    const pages = Math.max(1, Math.ceil(total / PAGE));
    const qs = (p: number) => {
      const u = new URLSearchParams(Object.entries(sp).filter(([, v]) => v) as [string, string][]);
      u.set("page", String(p));
      return `/expenses?${u.toString()}`;
    };
    if (can("expense.manage")) actions = <AddExpenseButton concerns={concerns} categories={categories} vendors={vendors} defaultOpen={sp.new === "1"} />;
    body = (
      <>
        <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
          <StatCard dark label="Filtered total" value={compactBdt(agg._sum.amount)} hint={`${total} entries · ${bdt(agg._sum.amount)}`} icon={CircleDollarSign} />
          <StatCard label="This month" value={compactBdt(month._sum.amount)} hint={bdt(month._sum.amount)} icon={CalendarDays} />
          <StatCard label="Unpaid / partial" value={compactBdt(unpaid._sum.amount)} hint={`${unpaid._count} entries`} icon={AlertTriangle} />
          <StatCard label="Linked to requests" value={compactBdt(reqLinked._sum.amount)} hint="Request-wise expenses" icon={Receipt} />
        </div>
        <Card>
          <form className="no-print flex flex-wrap gap-2 border-b border-neutral-100 p-4 [&>*]:min-w-[140px] [&>*]:flex-1" action="/expenses">
            <Input name="q" defaultValue={sp.q} placeholder="Search description, ref, tracking ID" className="h-9 min-w-[220px]! flex-[2]!" />
            <Select name="concern" defaultValue={sp.concern ?? ""} className="h-9">
              <option value="">All concerns</option>
              {concerns.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </Select>
            <Select name="category" defaultValue={sp.category ?? ""} className="h-9">
              <option value="">All categories</option>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </Select>
            <Select name="vendor" defaultValue={sp.vendor ?? ""} className="h-9">
              <option value="">All vendors</option>
              {vendors.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </Select>
            <Select name="pay" defaultValue={sp.pay ?? ""} className="h-9">
              <option value="">Any payment</option>
              <option value="PAID">Paid</option>
              <option value="PARTIAL">Partial</option>
              <option value="UNPAID">Unpaid</option>
            </Select>
            <Input type="date" name="from" defaultValue={sp.from} className="h-9" aria-label="From" title="From date" />
            <Input type="date" name="to" defaultValue={sp.to} className="h-9" aria-label="To" title="To date" />
            <Button type="submit" size="sm" className="h-9 min-w-0! flex-none!">Filter</Button>
          </form>
          {rows.length === 0 ? (
            <EmptyState title="No expenses found" message="Adjust the filters or record a new expense." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-neutral-100 bg-neutral-50/70 text-left text-[11px] font-semibold uppercase tracking-wide text-neutral-500">
                    <th className="px-5 py-2.5">Date</th>
                    <th className="px-3 py-2.5">Expense</th>
                    <th className="hidden px-3 py-2.5 md:table-cell">Concern</th>
                    <th className="hidden px-3 py-2.5 lg:table-cell">Vendor</th>
                    <th className="hidden px-3 py-2.5 xl:table-cell">Est. vs actual</th>
                    <th className="px-3 py-2.5">Payment</th>
                    <th className="px-3 py-2.5 text-right">Amount</th>
                    <th className="px-3 py-2.5" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100">
                  {rows.map((e) => {
                    const source = e.fuelRecord ? "Fuel" : e.maintenance ? "Vehicle maintenance" : e.utilityBill ? "Utility bill" : e.purchase ? "Purchase" : e.pettyCashTxn ? "Petty cash" : null;
                    return (
                      <tr key={e.id} className="hover:bg-neutral-50">
                        <td className="whitespace-nowrap px-5 py-3 text-neutral-600">{fmtDate(e.expenseDate)}</td>
                        <td className="px-3 py-3">
                          <p className="max-w-[360px] truncate font-medium text-neutral-900">{e.description}</p>
                          <p className="text-xs text-neutral-500">
                            {e.refNo} · {e.category.name}
                            {e.request && (
                              <> · <Link href={`/requests/${e.request.id}`} className="font-mono hover:underline">{e.request.trackingId}</Link></>
                            )}
                            {source && <> · {source}</>} · by {e.createdBy.name}
                          </p>
                        </td>
                        <td className="hidden px-3 py-3 md:table-cell">{e.concern.name}</td>
                        <td className="hidden px-3 py-3 lg:table-cell">{e.vendor ? <Link href={`/vendors/${e.vendor.id}`} className="hover:underline">{e.vendor.name}</Link> : "—"}</td>
                        <td className="hidden whitespace-nowrap px-3 py-3 text-xs text-neutral-500 xl:table-cell">{e.request ? `${bdt(e.request.approvedBudget ?? e.request.estimatedBudget, { decimals: false })} est.` : "—"}</td>
                        <td className="px-3 py-3">
                          <PayBadge status={e.paymentStatus} />
                          {e.paymentMethod && <span className="mt-0.5 hidden whitespace-nowrap text-xs text-neutral-500 sm:block">{e.paymentMethod}</span>}
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 text-right font-semibold tabular-nums">{bdt(e.amount)}</td>
                        <td className="px-3 py-3">
                          {can("expense.manage") && (
                            <ExpenseRowActions id={e.id} description={e.description} paymentStatus={e.paymentStatus} paymentMethod={e.paymentMethod} vendorId={e.vendorId} vendors={vendors} deletable={!source} />
                          )}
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

  if (tab === "petty-cash") {
    const [rows, balance, settings, monthOut] = await Promise.all([
      prisma.pettyCashTransaction.findMany({ orderBy: [{ createdAt: "desc" }], take: 1000, include: { concern: true, createdBy: { select: { name: true } }, request: { select: { trackingId: true } } } }),
      prisma.$transaction((tx) => pettyCashBalance(tx)),
      getSettings(),
      (() => {
        const { year, month0 } = dhakaNow();
        return prisma.pettyCashTransaction.aggregate({ where: { type: "EXPENSE", txnDate: { gte: dhakaMonthStart(year, month0) } }, _sum: { amount: true } });
      })(),
    ]);
    const totalIn = rows.filter((r) => r.type !== "EXPENSE").reduce((s, r) => s + Number(r.amount), 0);
    if (can("pettycash.manage")) actions = <PettyCashTools concerns={concerns} categories={categories} />;
    body = (
      <>
        <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
          <StatCard dark label="Current balance" value={bdt(balance, { decimals: false })} icon={Wallet} hint={balance < settings.pettyCashLowBalance ? "Below minimum balance" : "Cash in hand"} />
          <StatCard label="Spent this month" value={bdt(monthOut._sum.amount, { decimals: false })} icon={CalendarDays} />
          <StatCard label="Total funds received" value={compactBdt(totalIn)} icon={CircleDollarSign} />
          <StatCard label="Transactions" value={rows.length} icon={Receipt} />
        </div>
        {balance < settings.pettyCashLowBalance && (
          <div className="mb-4 flex items-center gap-2 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900 ring-1 ring-inset ring-amber-200">
            <AlertTriangle className="size-4" /> Petty cash is below the minimum balance of {bdt(settings.pettyCashLowBalance, { decimals: false })}.
          </div>
        )}
        <Card>
          <PettyCashTable rows={rows.map((r) => ({ id: r.id, date: r.txnDate.toISOString(), type: r.type, description: r.description, concern: r.concern?.name ?? "—", amount: Number(r.amount), balance: Number(r.balanceAfter), by: r.createdBy.name, tracking: r.request?.trackingId ?? null }))} />
        </Card>
      </>
    );
  }

  if (tab === "utilities") {
    const s = await getSettings();
    const bills = await prisma.utilityBill.findMany({ orderBy: [{ billMonth: "desc" }, { dueDate: "asc" }], include: { concern: true, vendor: true } });
    const now = Date.now();
    const unpaid = bills.filter((b) => b.status !== "PAID");
    const overdue = unpaid.filter((b) => b.dueDate.getTime() < now);
    if (can("records.manage")) actions = <AddBillButton concerns={concerns} vendors={vendors} />;
    const monthTotal = bills.filter((b) => b.billMonth.getTime() === bills[0]?.billMonth.getTime()).reduce((x, b) => x + Number(b.amount), 0);
    body = (
      <>
        <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
          <StatCard dark label="Unpaid bills" value={unpaid.length} hint={bdt(unpaid.reduce((x, b) => x + Number(b.amount), 0), { decimals: false })} icon={Lightbulb} />
          <StatCard label="Overdue" value={overdue.length} hint={overdue.length ? bdt(overdue.reduce((x, b) => x + Number(b.amount), 0), { decimals: false }) : "None"} icon={AlertTriangle} />
          <StatCard label="Latest month total" value={compactBdt(monthTotal)} hint={bills[0] ? fmtDate(bills[0].billMonth).slice(3) : ""} icon={CalendarDays} />
          <StatCard label="Bills recorded" value={bills.length} icon={Receipt} />
        </div>
        <Card>
          <BillsTable
            canManage={can("records.manage")}
            rows={bills.map((b) => ({
              id: b.id,
              utilityType: b.utilityType,
              concern: b.concern.name,
              concernId: b.concernId,
              provider: b.vendor?.name ?? "—",
              accountNo: b.accountNo,
              billMonth: b.billMonth.toISOString(),
              amount: Number(b.amount),
              dueDate: b.dueDate.toISOString(),
              paidDate: b.paidDate?.toISOString() ?? null,
              status: b.status,
              overdue: b.status !== "PAID" && b.dueDate.getTime() < now,
              dueSoon: b.status !== "PAID" && b.dueDate.getTime() >= now && b.dueDate.getTime() < now + s.billDueAlertDays * 86400000,
            }))}
          />
        </Card>
      </>
    );
  }

  if (tab === "sim") {
    const [sims, users] = await Promise.all([
      prisma.simCard.findMany({ orderBy: { mobileNumber: "asc" }, include: { user: { select: { name: true } }, concern: { select: { name: true } } } }),
      prisma.user.findMany({ where: { isActive: true }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
    ]);
    const active = sims.filter((x) => x.status === "ACTIVE");
    if (can("records.manage")) actions = <AddSimButton users={users} concerns={concerns} />;
    body = (
      <>
        <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
          <StatCard dark label="Active SIMs" value={active.length} icon={Smartphone} />
          <StatCard label="Monthly mobile bill" value={bdt(active.reduce((s, x) => s + Number(x.monthlyBill), 0), { decimals: false })} icon={CircleDollarSign} />
          <StatCard label="Over limit" value={active.filter((x) => Number(x.monthlyLimit) > 0 && Number(x.monthlyBill) > Number(x.monthlyLimit)).length} icon={AlertTriangle} />
          <StatCard label="Total registered" value={sims.length} icon={Receipt} />
        </div>
        <Card>
          <SimTable
            canManage={can("records.manage")}
            users={users}
            concerns={concerns}
            rows={sims.map((x) => ({ id: x.id, mobileNumber: x.mobileNumber, operator: x.operator, userId: x.userId, user: x.user?.name ?? null, concernId: x.concernId, concern: x.concern?.name ?? null, monthlyLimit: Number(x.monthlyLimit), monthlyBill: Number(x.monthlyBill), assignedDate: x.assignedDate?.toISOString() ?? null, status: x.status, notes: x.notes }))}
          />
        </Card>
      </>
    );
  }

  return (
    <>
      <PageHeader icon={Wallet} title="Expenses & Petty Cash" description="Administrative expenses, petty cash ledger, utility bills and mobile SIMs (BDT)" actions={<>{can("reports.view") && <LinkButton variant="secondary" href="/reports">Reports</LinkButton>}{actions}</>} />
      <Tabs tabs={tabs} active={tab} />
      {body}
    </>
  );
}
