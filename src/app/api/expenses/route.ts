import { z } from "zod";
import { prisma } from "@/lib/db";
import { route, parseBody, badRequest } from "@/lib/api";
import { clientIp } from "@/lib/auth";
import { zDate, zOptStr, zOptId, zMoney } from "@/lib/crud";
import { createExpense } from "@/lib/services/ledger";
import { logActivity } from "@/lib/audit";
import { bdt } from "@/lib/format";

const expenseSchema = z.object({
  description: z.string().trim().min(3, "Describe the expense").max(500),
  amount: zMoney("Amount").refine((n) => n > 0, "Amount must be more than 0"),
  expenseDate: zDate("Expense date"),
  concernId: z.string().min(1, "Select a concern"),
  categoryId: z.string().min(1, "Select a category"),
  vendorId: zOptId,
  requestId: zOptId,
  paymentStatus: z.enum(["UNPAID", "PARTIAL", "PAID"]).default("PAID"),
  paymentMethod: zOptStr(40),
});

export const POST = route("expense.manage", async (req, user) => {
  const d = await parseBody(req, expenseSchema);
  if (d.requestId) {
    const r = await prisma.request.findUnique({ where: { id: d.requestId } });
    if (!r) throw badRequest("Linked request not found");
    if (["REJECTED", "CANCELLED"].includes(r.status)) throw badRequest("Cannot add expenses to a rejected or cancelled request");
  }
  return prisma.$transaction(async (tx) => {
    const e = await createExpense(tx, user.id, d);
    await logActivity({ userId: user.id, action: "CREATE", entityType: "Expense", entityId: e.id, description: `Recorded expense ${e.refNo}: ${d.description} (${bdt(d.amount)})`, ip: await clientIp() }, tx);
    if (d.requestId) await logActivity({ userId: user.id, action: "EXPENSE", entityType: "Request", entityId: d.requestId, description: `Expense ${e.refNo} ${bdt(d.amount)} linked`, ip: await clientIp() }, tx);
    return e;
  });
});
