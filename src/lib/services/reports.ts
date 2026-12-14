import "server-only";
import { Prisma } from "@prisma/client";
import { prisma } from "../db";
import { STATUS_LABEL, OPEN_STATUSES } from "../status";
import { fmtDate, fmtMonth, parseDhakaDate, daysBetween } from "../format";

export type ColType = "text" | "money" | "number" | "date";
export interface Col { key: string; label: string; type?: ColType }
export interface ReportResult { title: string; columns: Col[]; rows: Record<string, string | number | null>[]; totals?: Record<string, number> }
export interface ReportFilters { from?: string; to?: string; concernId?: string; categoryId?: string }

export const REPORTS = [
  { key: "concern-expense", label: "Concern-wise Expense", icon: "Building2" },
  { key: "category-expense", label: "Category-wise Expense", icon: "LayoutGrid" },
  { key: "monthly-expense", label: "Monthly Expense", icon: "CalendarDays" },
  { key: "request-history", label: "Request History", icon: "History" },
  { key: "pending-requests", label: "Pending Requests", icon: "Hourglass" },
  { key: "vendor-purchase", label: "Vendor-wise Purchase", icon: "Handshake" },
  { key: "fuel", label: "Vehicle Fuel", icon: "Fuel" },
  { key: "vehicle-maintenance", label: "Vehicle Maintenance", icon: "CarFront" },
  { key: "petty-cash", label: "Petty Cash", icon: "Wallet" },
  { key: "utility-bills", label: "Utility Bills", icon: "Lightbulb" },
] as const;

export type ReportKey = (typeof REPORTS)[number]["key"];

/** Which permission a report needs besides reports.view */
export const REPORT_PERM: Record<ReportKey, "expense.view" | "request.viewAll" | "transport.view" | "pettycash.view" | "records.view" | "vendor.view"> = {
  "concern-expense": "expense.view",
  "category-expense": "expense.view",
  "monthly-expense": "expense.view",
  "request-history": "request.viewAll",
  "pending-requests": "request.viewAll",
  "vendor-purchase": "vendor.view",
  fuel: "transport.view",
  "vehicle-maintenance": "transport.view",
  "petty-cash": "pettycash.view",
  "utility-bills": "records.view",
};

function range(f: ReportFilters) {
  const r: { gte?: Date; lte?: Date } = {};
  if (f.from) r.gte = parseDhakaDate(f.from);
  if (f.to) r.lte = parseDhakaDate(f.to, true);
  return Object.keys(r).length ? r : undefined;
}

const sum = (rows: Record<string, unknown>[], k: string) => rows.reduce((s, r) => s + (Number(r[k]) || 0), 0);

export async function runReport(key: ReportKey, f: ReportFilters): Promise<ReportResult> {
  const dr = range(f);
  const expWhere: Prisma.ExpenseWhereInput = {
    ...(dr ? { expenseDate: dr } : {}),
    ...(f.concernId ? { concernId: f.concernId } : {}),
    ...(f.categoryId ? { categoryId: f.categoryId } : {}),
  };
  switch (key) {
    case "concern-expense": {
      const [g, concerns] = await Promise.all([
        prisma.expense.groupBy({ by: ["concernId"], where: expWhere, _sum: { amount: true }, _count: true }),
        prisma.concern.findMany(),
      ]);
      const total = g.reduce((s, x) => s + Number(x._sum.amount ?? 0), 0);
      const rows = concerns
        .map((c) => {
          const x = g.find((y) => y.concernId === c.id);
          const amt = Number(x?._sum.amount ?? 0);
          return { concern: c.name, entries: x?._count ?? 0, amount: amt, share: total ? Math.round((amt / total) * 1000) / 10 : 0 };
        })
        .filter((r) => !f.concernId || r.entries > 0)
        .sort((a, b) => b.amount - a.amount);
      return { title: "Concern-wise Expense Report", columns: [{ key: "concern", label: "Concern" }, { key: "entries", label: "Entries", type: "number" }, { key: "amount", label: "Total (BDT)", type: "money" }, { key: "share", label: "Share %", type: "number" }], rows, totals: { entries: sum(rows, "entries"), amount: total } };
    }
    case "category-expense": {
      const [g, cats] = await Promise.all([
        prisma.expense.groupBy({ by: ["categoryId"], where: expWhere, _sum: { amount: true }, _count: true }),
        prisma.category.findMany({ orderBy: { sortOrder: "asc" } }),
      ]);
      const total = g.reduce((s, x) => s + Number(x._sum.amount ?? 0), 0);
      const rows = cats
        .map((c) => {
          const x = g.find((y) => y.categoryId === c.id);
          const amt = Number(x?._sum.amount ?? 0);
          return { code: c.code, category: c.name, entries: x?._count ?? 0, amount: amt, share: total ? Math.round((amt / total) * 1000) / 10 : 0 };
        })
        .filter((r) => r.entries > 0);
      return { title: "Category-wise Expense Report", columns: [{ key: "code", label: "#" }, { key: "category", label: "Category" }, { key: "entries", label: "Entries", type: "number" }, { key: "amount", label: "Total (BDT)", type: "money" }, { key: "share", label: "Share %", type: "number" }], rows, totals: { entries: sum(rows, "entries"), amount: total } };
    }
    case "monthly-expense": {
      const conds = [Prisma.sql`TRUE`];
      if (dr?.gte) conds.push(Prisma.sql`"expenseDate" >= ${dr.gte}`);
      if (dr?.lte) conds.push(Prisma.sql`"expenseDate" <= ${dr.lte}`);
      if (f.concernId) conds.push(Prisma.sql`"concernId" = ${f.concernId}`);
      if (f.categoryId) conds.push(Prisma.sql`"categoryId" = ${f.categoryId}`);
      const res = await prisma.$queryRaw<{ m: Date; n: bigint; total: Prisma.Decimal }[]>`
        SELECT date_trunc('month', ("expenseDate" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Dhaka') AS m, COUNT(*) AS n, SUM(amount) AS total
        FROM "Expense" WHERE ${Prisma.join(conds, " AND ")} GROUP BY 1 ORDER BY 1`;
      const rows = res.map((r) => ({ month: new Date(r.m).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" }), entries: Number(r.n), amount: Number(r.total) }));
      return { title: "Monthly Expense Report", columns: [{ key: "month", label: "Month" }, { key: "entries", label: "Entries", type: "number" }, { key: "amount", label: "Total (BDT)", type: "money" }], rows, totals: { entries: sum(rows, "entries"), amount: sum(rows, "amount") } };
    }
    case "request-history":
    case "pending-requests": {
      const pending = key === "pending-requests";
      const reqs = await prisma.request.findMany({
        where: {
          ...(dr ? { createdAt: dr } : {}),
          ...(f.concernId ? { concernId: f.concernId } : {}),
          ...(f.categoryId ? { categoryId: f.categoryId } : {}),
          ...(pending ? { status: { in: OPEN_STATUSES } } : {}),
        },
        include: { concern: true, category: true, requester: true, approvedBy: true, assignedTo: true },
        orderBy: { createdAt: pending ? "asc" : "desc" },
        take: 5000,
      });
      const rows = reqs.map((r) => ({
        trackingId: r.trackingId,
        date: fmtDate(r.createdAt),
        concern: r.concern.name,
        category: r.category.name,
        title: r.title,
        requester: r.requester.name,
        priority: r.priority,
        status: STATUS_LABEL[r.status],
        ...(pending
          ? { age: daysBetween(r.createdAt), required: fmtDate(r.requiredDate), assigned: r.assignedTo?.name ?? "—", estimated: Number(r.estimatedBudget) }
          : { estimated: Number(r.estimatedBudget), approved: r.approvedBudget === null ? null : Number(r.approvedBudget), actual: r.actualCost === null ? null : Number(r.actualCost), approvedBy: r.approvedBy?.name ?? "—" }),
      }));
      const columns: Col[] = [
        { key: "trackingId", label: "Tracking ID" },
        { key: "date", label: "Date" },
        { key: "concern", label: "Concern" },
        { key: "category", label: "Category" },
        { key: "title", label: "Requirement" },
        { key: "requester", label: "Requested by" },
        { key: "priority", label: "Priority" },
        { key: "status", label: "Status" },
        ...(pending
          ? ([{ key: "age", label: "Age (days)", type: "number" }, { key: "required", label: "Required by" }, { key: "assigned", label: "Assigned to" }, { key: "estimated", label: "Estimated", type: "money" }] as Col[])
          : ([{ key: "estimated", label: "Estimated", type: "money" }, { key: "approved", label: "Approved", type: "money" }, { key: "actual", label: "Actual", type: "money" }, { key: "approvedBy", label: "Approved by" }] as Col[])),
      ];
      return { title: pending ? "Pending Request Report" : "Request History Report", columns, rows, totals: pending ? { estimated: sum(rows, "estimated") } : { estimated: sum(rows, "estimated"), approved: sum(rows, "approved"), actual: sum(rows, "actual") } };
    }
    case "vendor-purchase": {
      const [g, vendors] = await Promise.all([
        prisma.expense.groupBy({ by: ["vendorId"], where: { ...expWhere, vendorId: { not: null } }, _sum: { amount: true }, _count: true, _max: { expenseDate: true } }),
        prisma.vendor.findMany(),
      ]);
      const rows = g
        .map((x) => {
          const v = vendors.find((y) => y.id === x.vendorId);
          return { vendor: v?.name ?? "—", category: v?.serviceCategory ?? "", transactions: x._count, amount: Number(x._sum.amount ?? 0), last: fmtDate(x._max.expenseDate) };
        })
        .sort((a, b) => b.amount - a.amount);
      return { title: "Vendor-wise Purchase Report", columns: [{ key: "vendor", label: "Vendor" }, { key: "category", label: "Service" }, { key: "transactions", label: "Transactions", type: "number" }, { key: "amount", label: "Total (BDT)", type: "money" }, { key: "last", label: "Last transaction" }], rows, totals: { transactions: sum(rows, "transactions"), amount: sum(rows, "amount") } };
    }
    case "fuel": {
      const recs = await prisma.fuelRecord.findMany({
        where: { ...(dr ? { fillDate: dr } : {}), ...(f.concernId ? { concernId: f.concernId } : {}) },
        include: { vehicle: true, concern: true },
        orderBy: { fillDate: "desc" },
      });
      const rows = recs.map((r) => ({ date: fmtDate(r.fillDate), vehicle: r.vehicle.registrationNo, model: r.vehicle.model, concern: r.concern?.name ?? "—", fuel: r.fuelType, litres: Number(r.quantity), rate: Number(r.unitPrice), amount: Number(r.totalCost), odometer: r.odometer }));
      return { title: "Vehicle Fuel Report", columns: [{ key: "date", label: "Date" }, { key: "vehicle", label: "Vehicle" }, { key: "model", label: "Model" }, { key: "concern", label: "Concern" }, { key: "fuel", label: "Fuel" }, { key: "litres", label: "Litres", type: "number" }, { key: "rate", label: "Rate", type: "money" }, { key: "amount", label: "Cost (BDT)", type: "money" }, { key: "odometer", label: "Odometer", type: "number" }], rows, totals: { litres: sum(rows, "litres"), amount: sum(rows, "amount") } };
    }
    case "vehicle-maintenance": {
      const recs = await prisma.vehicleMaintenance.findMany({
        where: { ...(dr ? { serviceDate: dr } : {}), ...(f.concernId ? { vehicle: { concernId: f.concernId } } : {}) },
        include: { vehicle: true, vendor: true },
        orderBy: { serviceDate: "desc" },
      });
      const rows = recs.map((r) => ({ date: fmtDate(r.serviceDate), vehicle: r.vehicle.registrationNo, type: r.type.charAt(0) + r.type.slice(1).toLowerCase(), description: r.description, provider: r.vendor?.name ?? "—", parts: Number(r.partsCost), labour: Number(r.labourCost), amount: Number(r.totalCost), next: fmtDate(r.nextServiceDate) }));
      return { title: "Vehicle Maintenance Report", columns: [{ key: "date", label: "Date" }, { key: "vehicle", label: "Vehicle" }, { key: "type", label: "Type" }, { key: "description", label: "Work done" }, { key: "provider", label: "Service provider" }, { key: "parts", label: "Parts", type: "money" }, { key: "labour", label: "Labour", type: "money" }, { key: "amount", label: "Total (BDT)", type: "money" }, { key: "next", label: "Next service" }], rows, totals: { parts: sum(rows, "parts"), labour: sum(rows, "labour"), amount: sum(rows, "amount") } };
    }
    case "petty-cash": {
      const recs = await prisma.pettyCashTransaction.findMany({
        where: { ...(dr ? { txnDate: dr } : {}), ...(f.concernId ? { concernId: f.concernId } : {}) },
        include: { concern: true, createdBy: true },
        orderBy: [{ createdAt: "asc" }],
      });
      const rows = recs.map((r) => ({ date: fmtDate(r.txnDate), description: r.description, concern: r.concern?.name ?? "—", type: r.type === "FUND_IN" ? "Fund in" : r.type === "REFUND" ? "Refund" : "Expense", in: r.type !== "EXPENSE" ? Number(r.amount) : null, out: r.type === "EXPENSE" ? Number(r.amount) : null, balance: Number(r.balanceAfter), by: r.createdBy.name }));
      return { title: "Petty Cash Report", columns: [{ key: "date", label: "Date" }, { key: "description", label: "Description" }, { key: "concern", label: "Concern" }, { key: "type", label: "Type" }, { key: "in", label: "Cash in", type: "money" }, { key: "out", label: "Cash out", type: "money" }, { key: "balance", label: "Balance", type: "money" }, { key: "by", label: "Entered by" }], rows, totals: { in: sum(rows, "in"), out: sum(rows, "out") } };
    }
    case "utility-bills": {
      const recs = await prisma.utilityBill.findMany({
        where: { ...(dr ? { billMonth: dr } : {}), ...(f.concernId ? { concernId: f.concernId } : {}) },
        include: { concern: true, vendor: true },
        orderBy: [{ billMonth: "desc" }],
      });
      const rows = recs.map((r) => ({ month: fmtMonth(r.billMonth), utility: r.utilityType.charAt(0) + r.utilityType.slice(1).toLowerCase(), concern: r.concern.name, provider: r.vendor?.name ?? "—", account: r.accountNo ?? "—", amount: Number(r.amount), due: fmtDate(r.dueDate), paid: fmtDate(r.paidDate), status: r.status === "PAID" ? "Paid" : "Unpaid" }));
      return { title: "Utility Bill Report", columns: [{ key: "month", label: "Bill month" }, { key: "utility", label: "Utility" }, { key: "concern", label: "Concern" }, { key: "provider", label: "Provider" }, { key: "account", label: "Account" }, { key: "amount", label: "Amount (BDT)", type: "money" }, { key: "due", label: "Due date" }, { key: "paid", label: "Paid on" }, { key: "status", label: "Status" }], rows, totals: { amount: sum(rows, "amount") } };
    }
  }
}
