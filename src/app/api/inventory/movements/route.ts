import { z } from "zod";
import { prisma } from "@/lib/db";
import { route, parseBody, badRequest } from "@/lib/api";
import { clientIp } from "@/lib/auth";
import { zOptId, zOptStr } from "@/lib/crud";
import { logActivity } from "@/lib/audit";
import { notifyRoles } from "@/lib/notify";

const schema = z.object({
  itemId: z.string().min(1, "Select an item"),
  type: z.enum(["IN", "OUT", "ADJUST"]),
  quantity: z.coerce.number().int().refine((n) => n !== 0, "Quantity cannot be 0"),
  concernId: zOptId,
  requestId: zOptId,
  note: zOptStr(500),
});

export const POST = route("inventory.manage", async (req, user) => {
  const d = await parseBody(req, schema);
  if (d.type !== "ADJUST" && d.quantity < 0) throw badRequest("Quantity must be positive");
  if (d.type === "OUT" && !d.concernId) throw badRequest("Select the concern receiving the items");
  const res = await prisma.$transaction(async (tx) => {
    const item = await tx.inventoryItem.findUnique({ where: { id: d.itemId } });
    if (!item) throw badRequest("Item not found");
    const delta = d.type === "OUT" ? -d.quantity : d.quantity;
    if (item.quantityOnHand + delta < 0) throw badRequest(`Only ${item.quantityOnHand} ${item.unit} in stock`);
    const updated = await tx.inventoryItem.update({ where: { id: item.id }, data: { quantityOnHand: { increment: delta } } });
    const m = await tx.stockMovement.create({
      data: { itemId: item.id, type: d.type, quantity: d.quantity, balanceAfter: updated.quantityOnHand, concernId: d.concernId, requestId: d.requestId, note: d.note, createdById: user.id },
    });
    const verb = d.type === "OUT" ? "Issued" : d.type === "IN" ? "Received" : "Adjusted";
    await logActivity({ userId: user.id, action: `STOCK_${d.type}`, entityType: "InventoryItem", entityId: item.id, description: `${verb} ${Math.abs(d.quantity)} ${item.unit} of ${item.name} (balance ${updated.quantityOnHand})`, ip: await clientIp() }, tx);
    if (d.requestId) await logActivity({ userId: user.id, action: `STOCK_${d.type}`, entityType: "Request", entityId: d.requestId, description: `${verb} ${Math.abs(d.quantity)} ${item.unit} of ${item.name} from stock`, ip: await clientIp() }, tx);
    return { m, updated, wasAbove: item.quantityOnHand > item.reorderLevel };
  });
  if (res.updated.quantityOnHand <= res.updated.reorderLevel && res.wasAbove) {
    await notifyRoles(["ADMIN", "MANAGER"], {
      type: "LOW_STOCK",
      title: `Low stock: ${res.updated.name}`,
      message: `Only ${res.updated.quantityOnHand} ${res.updated.unit} left (reorder level ${res.updated.reorderLevel}).`,
      link: "/inventory",
    });
  }
  return res.m;
});
