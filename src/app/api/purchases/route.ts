import { z } from "zod";
import { prisma } from "@/lib/db";
import { route, parseBody, badRequest } from "@/lib/api";
import { clientIp } from "@/lib/auth";
import { zDate, zOptStr, zOptId } from "@/lib/crud";
import { createExpense } from "@/lib/services/ledger";
import { logActivity } from "@/lib/audit";
import { shortRef } from "@/lib/refs";
import { bdt } from "@/lib/format";

const schema = z.object({
  vendorId: zOptId,
  concernId: z.string().min(1, "Select a concern"),
  categoryId: z.string().min(1, "Select a category"),
  requestId: zOptId,
  purchaseDate: zDate("Purchase date"),
  paymentStatus: z.enum(["UNPAID", "PARTIAL", "PAID"]).default("PAID"),
  paymentMethod: zOptStr(40),
  notes: zOptStr(2000),
  items: z
    .array(
      z.object({
        itemId: zOptId,
        description: z.string().trim().min(1, "Item description is required").max(200),
        quantity: z.coerce.number().int().positive("Quantity must be at least 1").max(1_000_000),
        unitPrice: z.coerce.number().min(0).max(100_000_000),
      }),
    )
    .min(1, "Add at least one item"),
});

export const POST = route("inventory.manage", async (req, user) => {
  const d = await parseBody(req, schema);
  const total = d.items.reduce((s, i) => s + i.quantity * i.unitPrice, 0);
  if (total <= 0) throw badRequest("Purchase total must be more than 0");
  return prisma.$transaction(async (tx) => {
    const p = await tx.purchase.create({
      data: {
        refNo: shortRef("PUR"),
        vendorId: d.vendorId,
        concernId: d.concernId,
        categoryId: d.categoryId,
        requestId: d.requestId,
        purchaseDate: d.purchaseDate,
        totalAmount: total,
        paymentStatus: d.paymentStatus,
        notes: d.notes,
        createdById: user.id,
        items: {
          create: d.items.map((i) => ({ itemId: i.itemId, description: i.description, quantity: i.quantity, unitPrice: i.unitPrice, total: i.quantity * i.unitPrice })),
        },
      },
    });
    // stock received
    for (const i of d.items) {
      if (!i.itemId) continue;
      const item = await tx.inventoryItem.update({
        where: { id: i.itemId },
        data: { quantityOnHand: { increment: i.quantity }, unitCost: i.unitPrice },
      });
      await tx.stockMovement.create({
        data: { itemId: i.itemId, type: "IN", quantity: i.quantity, balanceAfter: item.quantityOnHand, purchaseId: p.id, requestId: d.requestId, concernId: d.concernId, note: `Purchase ${p.refNo}`, createdById: user.id },
      });
    }
    await createExpense(tx, user.id, {
      description: `Purchase ${p.refNo}: ${d.items.map((i) => i.description).join(", ").slice(0, 200)}`,
      amount: total,
      expenseDate: d.purchaseDate,
      concernId: d.concernId,
      categoryId: d.categoryId,
      vendorId: d.vendorId,
      requestId: d.requestId,
      purchaseId: p.id,
      paymentStatus: d.paymentStatus,
      paymentMethod: d.paymentMethod,
    });
    if (d.requestId && d.vendorId) await tx.request.update({ where: { id: d.requestId }, data: { vendorId: d.vendorId } });
    await logActivity({ userId: user.id, action: "PURCHASE", entityType: "Purchase", entityId: p.id, description: `Purchase ${p.refNo} recorded (${bdt(total)}, ${d.items.length} item${d.items.length > 1 ? "s" : ""})`, ip: await clientIp() }, tx);
    if (d.requestId) await logActivity({ userId: user.id, action: "PURCHASE", entityType: "Request", entityId: d.requestId, description: `Purchase ${p.refNo} ${bdt(total)} made for this request`, ip: await clientIp() }, tx);
    return p;
  });
});
