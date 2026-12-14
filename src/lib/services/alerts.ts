import "server-only";
import { prisma } from "../db";
import { getSettings } from "../settings";
import { notifyUsers } from "../notify";
import { OPEN_STATUSES, PENDING_STATUSES } from "../status";
import { bdt, fmtDate, isoDate } from "../format";
import { pettyCashBalance } from "./ledger";

let lastRun = 0;

/**
 * Generates time-based notifications (overdue requests, long-pending requests, bills due,
 * low stock, low petty cash). Each alert has a dedupe key so it is sent once.
 * Called from the app layout (throttled) and from /api/cron/alerts for schedulers.
 */
export async function runAlerts(force = false) {
  if (!force && Date.now() - lastRun < 10 * 60 * 1000) return;
  lastRun = Date.now();
  const s = await getSettings();
  const today = isoDate(new Date());
  const staff = await prisma.user.findMany({ where: { role: { in: ["ADMIN", "MANAGER"] }, isActive: true }, select: { id: true } });
  const staffIds = staff.map((u) => u.id);

  // overdue: required date passed, still open
  const overdue = await prisma.request.findMany({
    where: { status: { in: OPEN_STATUSES }, requiredDate: { lt: new Date() } },
    select: { id: true, trackingId: true, title: true, requesterId: true, assignedToId: true, requiredDate: true },
  });
  for (const r of overdue) {
    await notifyUsers([...staffIds, r.requesterId, ...(r.assignedToId ? [r.assignedToId] : [])], {
      type: "REQUEST_OVERDUE",
      title: `Overdue: ${r.trackingId}`,
      message: `“${r.title}” was required by ${fmtDate(r.requiredDate)} and is still open.`,
      link: `/requests/${r.id}`,
      dedupeKey: `overdue:${r.id}`,
    });
  }

  // pending for too long
  const cutoff = new Date(Date.now() - s.pendingAlertDays * 86400000);
  const stale = await prisma.request.findMany({
    where: { status: { in: PENDING_STATUSES }, createdAt: { lt: cutoff } },
    select: { id: true, trackingId: true, title: true },
  });
  for (const r of stale) {
    await notifyUsers(staffIds, {
      type: "REQUEST_PENDING_LONG",
      title: `Pending over ${s.pendingAlertDays} days: ${r.trackingId}`,
      message: `“${r.title}” is still waiting for action.`,
      link: `/requests/${r.id}`,
      dedupeKey: `stale:${r.id}`,
    });
  }

  // bills due soon / overdue
  const dueBy = new Date(Date.now() + s.billDueAlertDays * 86400000);
  const bills = await prisma.utilityBill.findMany({ where: { status: { not: "PAID" }, dueDate: { lte: dueBy } }, include: { concern: true } });
  for (const b of bills) {
    await notifyUsers(staffIds, {
      type: "BILL_DUE",
      title: `${b.utilityType.charAt(0) + b.utilityType.slice(1).toLowerCase()} bill ${b.dueDate < new Date() ? "overdue" : "due"}`,
      message: `${b.concern.name}: ${bdt(b.amount)} due on ${fmtDate(b.dueDate)}.`,
      link: `/expenses?tab=utilities`,
      dedupeKey: `bill:${b.id}`,
    });
  }

  // low stock (once per day per item)
  const items = await prisma.$queryRaw<{ id: string; name: string; quantityOnHand: number; unit: string; reorderLevel: number }[]>`
    SELECT id, name, "quantityOnHand", unit, "reorderLevel" FROM "InventoryItem" WHERE "isActive" AND "quantityOnHand" <= "reorderLevel"`;
  for (const i of items) {
    await notifyUsers(staffIds, {
      type: "LOW_STOCK",
      title: `Low stock: ${i.name}`,
      message: `Only ${i.quantityOnHand} ${i.unit} left (reorder level ${i.reorderLevel}).`,
      link: `/inventory`,
      dedupeKey: `lowstock:${i.id}:${today}`,
    });
  }

  // petty cash low
  const bal = await prisma.$transaction((tx) => pettyCashBalance(tx));
  if (bal < s.pettyCashLowBalance) {
    await notifyUsers(staffIds, {
      type: "PETTY_CASH_LOW",
      title: "Petty cash balance is low",
      message: `Current balance ${bdt(bal)} is below ${bdt(s.pettyCashLowBalance)}.`,
      link: `/expenses?tab=petty-cash`,
      dedupeKey: `pettycash:${today}`,
    });
  }
}
