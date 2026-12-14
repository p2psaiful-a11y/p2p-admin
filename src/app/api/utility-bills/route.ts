import { z } from "zod";
import { prisma } from "@/lib/db";
import { route, parseBody } from "@/lib/api";
import { clientIp } from "@/lib/auth";
import { zDate, zOptDate, zOptStr, zOptId, zMoney } from "@/lib/crud";
import { createExpense, categoryIdBySlug } from "@/lib/services/ledger";
import { logActivity } from "@/lib/audit";
import { bdt, fmtMonth, parseDhakaDate } from "@/lib/format";

const utilitySchema = z.object({
  utilityType: z.enum(["ELECTRICITY", "GAS", "WATER", "INTERNET", "TELEPHONE", "OTHER"]),
  concernId: z.string().min(1, "Select a concern"),
  vendorId: zOptId,
  accountNo: zOptStr(80),
  billMonth: z.string().regex(/^\d{4}-\d{2}$/, "Select the bill month").transform((s) => parseDhakaDate(`${s}-01`)),
  amount: zMoney("Bill amount").refine((n) => n > 0, "Bill amount must be more than 0"),
  dueDate: zDate("Due date"),
  status: z.enum(["UNPAID", "PAID"]).default("UNPAID"),
  paidDate: zOptDate,
  paymentMethod: zOptStr(40),
  notes: zOptStr(1000),
});

export const POST = route("records.manage", async (req, user) => {
  const d = await parseBody(req, utilitySchema);
  return prisma.$transaction(async (tx) => {
    let expenseId: string | null = null;
    const label = `${d.utilityType.charAt(0) + d.utilityType.slice(1).toLowerCase()} bill ${fmtMonth(d.billMonth)}`;
    if (d.status === "PAID") {
      const concern = await tx.concern.findUniqueOrThrow({ where: { id: d.concernId } });
      const e = await createExpense(tx, user.id, {
        description: `${label} – ${concern.name}`,
        amount: d.amount,
        expenseDate: d.paidDate ?? new Date(),
        concernId: d.concernId,
        categoryId: await categoryIdBySlug(tx, "utilities"),
        vendorId: d.vendorId,
        paymentMethod: d.paymentMethod,
      });
      expenseId = e.id;
    }
    const b = await tx.utilityBill.create({
      data: {
        utilityType: d.utilityType,
        concernId: d.concernId,
        vendorId: d.vendorId,
        accountNo: d.accountNo,
        billMonth: d.billMonth,
        amount: d.amount,
        dueDate: d.dueDate,
        status: d.status,
        paidDate: d.status === "PAID" ? d.paidDate ?? new Date() : null,
        notes: d.notes,
        expenseId,
        createdById: user.id,
      },
    });
    await logActivity({ userId: user.id, action: "CREATE", entityType: "UtilityBill", entityId: b.id, description: `Recorded ${label} ${bdt(d.amount)} (${d.status.toLowerCase()})`, ip: await clientIp() }, tx);
    return b;
  });
});
