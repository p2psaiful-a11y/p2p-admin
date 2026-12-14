import "server-only";
import { Prisma, type PaymentStatus } from "@prisma/client";
import { shortRef } from "../refs";
import { badRequest } from "../api";

type Tx = Prisma.TransactionClient;

export async function pettyCashBalance(tx: Tx) {
  const last = await tx.pettyCashTransaction.findFirst({ orderBy: [{ createdAt: "desc" }, { id: "desc" }] });
  return last ? Number(last.balanceAfter) : 0;
}

/** Serialise ledger writes so running balances never interleave. */
async function lockLedger(tx: Tx) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(424242)`;
}

export async function addPettyCash(
  tx: Tx,
  userId: string,
  d: { type: "FUND_IN" | "EXPENSE" | "REFUND"; amount: number; description: string; txnDate: Date; concernId?: string | null; requestId?: string | null; expenseId?: string | null },
) {
  if (d.amount <= 0) throw badRequest("Amount must be greater than zero");
  await lockLedger(tx);
  const bal = await pettyCashBalance(tx);
  const next = d.type === "EXPENSE" ? bal - d.amount : bal + d.amount;
  if (next < 0) throw badRequest(`Insufficient petty cash balance (available ৳ ${bal.toLocaleString("en-IN")})`);
  return tx.pettyCashTransaction.create({
    data: {
      type: d.type,
      amount: d.amount,
      balanceAfter: next,
      description: d.description,
      txnDate: d.txnDate,
      concernId: d.concernId ?? null,
      requestId: d.requestId ?? null,
      expenseId: d.expenseId ?? null,
      createdById: userId,
    },
  });
}

export interface ExpenseInput {
  description: string;
  amount: number;
  expenseDate: Date;
  concernId: string;
  categoryId: string;
  vendorId?: string | null;
  requestId?: string | null;
  purchaseId?: string | null;
  paymentStatus?: PaymentStatus;
  paymentMethod?: string | null;
}

/** Creates an expense. Paying by "Petty Cash" also posts to the petty cash ledger. */
export async function createExpense(tx: Tx, userId: string, d: ExpenseInput) {
  const expense = await tx.expense.create({
    data: {
      refNo: shortRef("EXP"),
      description: d.description,
      amount: d.amount,
      expenseDate: d.expenseDate,
      concernId: d.concernId,
      categoryId: d.categoryId,
      vendorId: d.vendorId || null,
      requestId: d.requestId || null,
      purchaseId: d.purchaseId || null,
      paymentStatus: d.paymentStatus ?? "PAID",
      paymentMethod: d.paymentMethod || null,
      createdById: userId,
    },
  });
  if (d.paymentMethod === "Petty Cash") {
    await addPettyCash(tx, userId, {
      type: "EXPENSE",
      amount: d.amount,
      description: d.description,
      txnDate: d.expenseDate,
      concernId: d.concernId,
      requestId: d.requestId,
      expenseId: expense.id,
    });
  }
  if (d.requestId) await syncRequestActualCost(tx, d.requestId);
  return expense;
}

/** Request.actualCost is always the sum of its linked expenses. */
export async function syncRequestActualCost(tx: Tx, requestId: string) {
  const agg = await tx.expense.aggregate({ where: { requestId }, _sum: { amount: true } });
  await tx.request.update({ where: { id: requestId }, data: { actualCost: agg._sum.amount ?? 0 } });
}

export async function categoryIdBySlug(tx: Tx, slug: string) {
  const c = await tx.category.findUnique({ where: { slug }, select: { id: true } });
  if (!c) throw badRequest(`Category ${slug} is missing`);
  return c.id;
}

/**
 * Remove an expense created by another module (fuel, maintenance, utility bill).
 * If it was paid from petty cash, the cash is returned to the ledger with a reversal entry.
 */
export async function removeExpense(tx: Tx, userId: string, expenseId: string) {
  const e = await tx.expense.findUnique({ where: { id: expenseId }, include: { pettyCashTxn: true } });
  if (!e) return;
  if (e.pettyCashTxn) {
    await tx.pettyCashTransaction.update({ where: { id: e.pettyCashTxn.id }, data: { expenseId: null } });
    await addPettyCash(tx, userId, {
      type: "REFUND",
      amount: Number(e.amount),
      description: `Reversal: ${e.description}`,
      txnDate: new Date(),
      concernId: e.concernId,
    });
  }
  await tx.expense.delete({ where: { id: expenseId } });
  if (e.requestId) await syncRequestActualCost(tx, e.requestId);
}
