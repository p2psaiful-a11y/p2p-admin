import "server-only";
import { Prisma } from "@prisma/client";
import { prisma } from "../db";
import type { CurrentUser } from "../auth";
import { can } from "../permissions";
import { requestScope } from "./requests";
import { PENDING_STATUSES, STATUS_LABEL, STATUS_ORDER } from "../status";
import { dhakaMonthStart, dhakaNow } from "../format";
import { getSettings } from "../settings";
import { pettyCashBalance } from "./ledger";

export async function dashboardData(user: CurrentUser, concernId?: string) {
  const settings = await getSettings();
  const scope: Prisma.RequestWhereInput = { AND: [requestScope(user), concernId ? { concernId } : {}] };
  const showMoney = can(user, "expense.view");
  const expWhere: Prisma.ExpenseWhereInput = concernId ? { concernId } : {};
  const { year, month0 } = dhakaNow();
  const monthStart = dhakaMonthStart(year, month0);
  const yearAgo = dhakaMonthStart(year, month0 - 11);
  const staleCutoff = new Date(Date.now() - settings.pendingAlertDays * 86400000);

  const [statusGroups, totalExp, monthExp, recent, stale, concerns, byConcernReq] = await Promise.all([
    prisma.request.groupBy({ by: ["status"], where: scope, _count: true }),
    showMoney ? prisma.expense.aggregate({ where: expWhere, _sum: { amount: true } }) : null,
    showMoney ? prisma.expense.aggregate({ where: { ...expWhere, expenseDate: { gte: monthStart } }, _sum: { amount: true } }) : null,
    prisma.request.findMany({
      where: scope,
      orderBy: { updatedAt: "desc" },
      take: 8,
      include: { concern: { select: { name: true } }, category: { select: { name: true, icon: true } }, requester: { select: { name: true } } },
    }),
    prisma.request.findMany({
      where: { AND: [scope, { status: { in: PENDING_STATUSES }, createdAt: { lt: staleCutoff } }] },
      orderBy: { createdAt: "asc" },
      take: 6,
      include: { concern: { select: { name: true } }, requester: { select: { name: true } } },
    }),
    prisma.concern.findMany({ where: { isActive: true, ...(concernId ? { id: concernId } : {}) }, orderBy: { name: "asc" } }),
    prisma.request.groupBy({ by: ["concernId", "status"], where: scope, _count: true }),
  ]);

  const counts = Object.fromEntries(STATUS_ORDER.map((s) => [s, 0])) as Record<string, number>;
  for (const g of statusGroups) counts[g.status] = g._count;
  const total = Object.values(counts).reduce((a, b) => a + b, 0);

  // expenses by concern / category / month
  let byConcernExp: { concernId: string; total: number }[] = [];
  let byCategory: { name: string; total: number }[] = [];
  let monthly: { month: string; total: number }[] = [];
  let recentExpenses: Awaited<ReturnType<typeof prisma.expense.findMany>> = [];
  let pettyBalance: number | null = null;
  if (showMoney) {
    const [bc, bcat, mon, rexp] = await Promise.all([
      prisma.expense.groupBy({ by: ["concernId"], where: expWhere, _sum: { amount: true } }),
      prisma.expense.groupBy({ by: ["categoryId"], where: expWhere, _sum: { amount: true } }),
      prisma.$queryRaw<{ m: Date; total: Prisma.Decimal }[]>`
        SELECT date_trunc('month', ("expenseDate" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Dhaka') AS m, SUM(amount) AS total
        FROM "Expense"
        WHERE "expenseDate" >= ${yearAgo} ${concernId ? Prisma.sql`AND "concernId" = ${concernId}` : Prisma.empty}
        GROUP BY 1 ORDER BY 1`,
      prisma.expense.findMany({
        where: expWhere,
        orderBy: { createdAt: "desc" },
        take: 5,
        include: { concern: { select: { name: true } }, vendor: { select: { name: true } }, category: { select: { name: true } } },
      }),
    ]);
    byConcernExp = bc.map((x) => ({ concernId: x.concernId, total: Number(x._sum.amount ?? 0) }));
    const cats = await prisma.category.findMany({ select: { id: true, name: true } });
    const catName = Object.fromEntries(cats.map((c) => [c.id, c.name]));
    byCategory = bcat
      .map((x) => ({ name: catName[x.categoryId] ?? "Other", total: Number(x._sum.amount ?? 0) }))
      .sort((a, b) => b.total - a.total);
    const monthMap = new Map(mon.map((r) => [new Date(r.m).toISOString().slice(0, 7), Number(r.total)]));
    monthly = Array.from({ length: 12 }, (_, i) => {
      const d = new Date(Date.UTC(year, month0 - 11 + i, 1));
      const key = d.toISOString().slice(0, 7);
      return { month: d.toLocaleDateString("en-GB", { month: "short", year: "2-digit", timeZone: "UTC" }), total: monthMap.get(key) ?? 0 };
    });
    recentExpenses = rexp;
    if (can(user, "pettycash.view")) pettyBalance = await prisma.$transaction((tx) => pettyCashBalance(tx));
  }

  const concernRows = concerns.map((c) => {
    const rows = byConcernReq.filter((g) => g.concernId === c.id);
    const req = rows.reduce((s, g) => s + g._count, 0);
    const pending = rows.filter((g) => PENDING_STATUSES.includes(g.status)).reduce((s, g) => s + g._count, 0);
    const completed = rows.filter((g) => g.status === "COMPLETED").reduce((s, g) => s + g._count, 0);
    const inProgress = rows.filter((g) => g.status === "APPROVED" || g.status === "PROCESSING").reduce((s, g) => s + g._count, 0);
    return { id: c.id, name: c.name, code: c.code, requests: req, pending, inProgress, completed, spend: byConcernExp.find((x) => x.concernId === c.id)?.total ?? 0 };
  });

  return {
    settings,
    showMoney,
    counts,
    total,
    totalExpense: Number(totalExp?._sum.amount ?? 0),
    monthExpense: Number(monthExp?._sum.amount ?? 0),
    statusData: STATUS_ORDER.filter((s) => counts[s] > 0).map((s) => ({ name: STATUS_LABEL[s], value: counts[s], key: s })),
    byCategory,
    monthly,
    concernRows,
    recent,
    stale,
    recentExpenses,
    pettyBalance,
  };
}
