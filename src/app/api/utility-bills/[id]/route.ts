import { z } from "zod";
import { prisma } from "@/lib/db";
import { route, parseBody, notFound, badRequest } from "@/lib/api";
import { clientIp } from "@/lib/auth";
import { zOptDate, zOptStr } from "@/lib/crud";
import { createExpense, categoryIdBySlug, removeExpense } from "@/lib/services/ledger";
import { logActivity } from "@/lib/audit";
import { bdt, fmtMonth } from "@/lib/format";

const paySchema = z.object({ action: z.literal("pay"), paidDate: zOptDate, paymentMethod: zOptStr(40) });

export const PATCH = route<{ id: string }>("records.manage", async (req, user, { id }) => {
  const d = await parseBody(req, paySchema);
  const b = await prisma.utilityBill.findUnique({ where: { id }, include: { concern: true } });
  if (!b) throw notFound();
  if (b.status === "PAID") throw badRequest("This bill is already paid");
  return prisma.$transaction(async (tx) => {
    const label = `${b.utilityType.charAt(0) + b.utilityType.slice(1).toLowerCase()} bill ${fmtMonth(b.billMonth)}`;
    const paidDate = d.paidDate ?? new Date();
    const e = await createExpense(tx, user.id, {
      description: `${label} – ${b.concern.name}`,
      amount: Number(b.amount),
      expenseDate: paidDate,
      concernId: b.concernId,
      categoryId: await categoryIdBySlug(tx, "utilities"),
      vendorId: b.vendorId,
      paymentMethod: d.paymentMethod,
    });
    const u = await tx.utilityBill.update({ where: { id }, data: { status: "PAID", paidDate, expenseId: e.id } });
    await logActivity({ userId: user.id, action: "PAYMENT", entityType: "UtilityBill", entityId: id, description: `Paid ${label} ${bdt(b.amount)} for ${b.concern.name}`, ip: await clientIp() }, tx);
    return u;
  });
});

export const DELETE = route<{ id: string }>("records.manage", async (_req, user, { id }) => {
  const b = await prisma.utilityBill.findUnique({ where: { id } });
  if (!b) throw notFound();
  await prisma.$transaction(async (tx) => {
    await tx.utilityBill.delete({ where: { id } });
    if (b.expenseId) await removeExpense(tx, user.id, b.expenseId);
    await logActivity({ userId: user.id, action: "DELETE", entityType: "UtilityBill", entityId: id, description: `Deleted ${b.utilityType.toLowerCase()} bill ${fmtMonth(b.billMonth)} (${bdt(b.amount)})`, ip: await clientIp() }, tx);
  });
  return { ok: true };
});
