import { z } from "zod";
import { prisma } from "@/lib/db";
import { route, parseBody, badRequest } from "@/lib/api";
import { clientIp } from "@/lib/auth";
import { zDate, zOptId, zMoney } from "@/lib/crud";
import { addPettyCash, createExpense, categoryIdBySlug } from "@/lib/services/ledger";
import { logActivity } from "@/lib/audit";
import { bdt } from "@/lib/format";

const schema = z.object({
  type: z.enum(["FUND_IN", "EXPENSE", "REFUND"]),
  amount: zMoney("Amount").refine((n) => n > 0, "Amount must be more than 0"),
  description: z.string().trim().min(3, "Add a description").max(500),
  txnDate: zDate("Date"),
  concernId: zOptId,
  categoryId: zOptId,
  requestId: zOptId,
});

export const POST = route("pettycash.manage", async (req, user) => {
  const d = await parseBody(req, schema);
  return prisma.$transaction(async (tx) => {
    if (d.type === "EXPENSE") {
      if (!d.concernId) throw badRequest("Select the concern for this expense");
      // creates the expense and the ledger entry together
      const e = await createExpense(tx, user.id, {
        description: d.description,
        amount: d.amount,
        expenseDate: d.txnDate,
        concernId: d.concernId,
        categoryId: d.categoryId || (await categoryIdBySlug(tx, "petty-cash")),
        requestId: d.requestId,
        paymentMethod: "Petty Cash",
      });
      await logActivity({ userId: user.id, action: "PETTY_CASH", entityType: "PettyCash", entityId: e.id, description: `Petty cash expense ${bdt(d.amount)}: ${d.description}`, ip: await clientIp() }, tx);
      return e;
    }
    const t = await addPettyCash(tx, user.id, d);
    await logActivity({ userId: user.id, action: "PETTY_CASH", entityType: "PettyCash", entityId: t.id, description: `Petty cash ${d.type === "FUND_IN" ? "fund received" : "refund"} ${bdt(d.amount)}: ${d.description}`, ip: await clientIp() }, tx);
    return t;
  });
});
