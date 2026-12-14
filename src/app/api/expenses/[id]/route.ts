import { z } from "zod";
import { prisma } from "@/lib/db";
import { route, parseBody, notFound, badRequest } from "@/lib/api";
import { clientIp } from "@/lib/auth";
import { zOptStr, zOptId } from "@/lib/crud";
import { syncRequestActualCost } from "@/lib/services/ledger";
import { logActivity } from "@/lib/audit";
import { bdt } from "@/lib/format";

/** Only payment status / method / vendor / description are editable; amounts are fixed once posted. */
const schema = z.object({
  description: z.string().trim().min(3).max(500).optional(),
  paymentStatus: z.enum(["UNPAID", "PARTIAL", "PAID"]).optional(),
  paymentMethod: zOptStr(40),
  vendorId: zOptId,
});

async function load(id: string) {
  const e = await prisma.expense.findUnique({
    where: { id },
    include: { fuelRecord: true, maintenance: true, utilityBill: true, pettyCashTxn: true, purchase: true },
  });
  if (!e) throw notFound();
  return e;
}

export const PATCH = route<{ id: string }>("expense.manage", async (req, user, { id }) => {
  const d = await parseBody(req, schema);
  const e = await load(id);
  const u = await prisma.expense.update({ where: { id }, data: { ...d, paymentMethod: d.paymentMethod ?? e.paymentMethod } });
  const changed = (Object.keys(d) as (keyof typeof d)[]).filter((k) => String(e[k] ?? "") !== String(d[k] ?? ""));
  await logActivity({ userId: user.id, action: "UPDATE", entityType: "Expense", entityId: id, description: `Updated expense ${e.refNo} (${changed.join(", ") || "no changes"})`, ip: await clientIp() });
  return u;
});

export const DELETE = route<{ id: string }>("expense.manage", async (_req, user, { id }) => {
  const e = await load(id);
  if (e.fuelRecord || e.maintenance || e.utilityBill || e.purchase)
    throw badRequest("This expense belongs to a fuel, maintenance, utility or purchase record. Delete it from that record instead.");
  if (e.pettyCashTxn) throw badRequest("This expense was paid from petty cash. Record a refund in the petty cash ledger instead.");
  await prisma.$transaction(async (tx) => {
    await tx.expense.delete({ where: { id } });
    if (e.requestId) await syncRequestActualCost(tx, e.requestId);
    await logActivity({ userId: user.id, action: "DELETE", entityType: "Expense", entityId: id, description: `Deleted expense ${e.refNo}: ${e.description} (${bdt(e.amount)})`, metadata: { amount: Number(e.amount), requestId: e.requestId }, ip: await clientIp() }, tx);
  });
  return { ok: true };
});
