import { z } from "zod";
import { prisma } from "@/lib/db";
import { route, parseBody, badRequest } from "@/lib/api";
import { clientIp } from "@/lib/auth";
import { zDate, zOptStr, zOptId } from "@/lib/crud";
import { createExpense, categoryIdBySlug } from "@/lib/services/ledger";
import { logActivity } from "@/lib/audit";
import { bdt } from "@/lib/format";

const schema = z.object({
  vehicleId: z.string().min(1, "Select a vehicle"),
  concernId: zOptId,
  fillDate: zDate("Date"),
  fuelType: z.string().min(1, "Select fuel type"),
  quantity: z.coerce.number().positive("Quantity must be more than 0").max(10000),
  unitPrice: z.coerce.number().positive("Price per litre must be more than 0").max(100000),
  odometer: z.coerce.number().int().min(0).optional().nullable(),
  station: zOptStr(),
  paymentMethod: zOptStr(40),
});

export const POST = route("transport.manage", async (req, user) => {
  const d = await parseBody(req, schema);
  const v = await prisma.vehicle.findUnique({ where: { id: d.vehicleId } });
  if (!v) throw badRequest("Vehicle not found");
  const concernId = d.concernId || v.concernId;
  if (!concernId) throw badRequest("Select the concern this fuel is charged to");
  const total = Math.round(d.quantity * d.unitPrice * 100) / 100;
  const rec = await prisma.$transaction(async (tx) => {
    const exp = await createExpense(tx, user.id, {
      description: `Fuel ${d.quantity}L ${d.fuelType} – ${v.registrationNo}`,
      amount: total,
      expenseDate: d.fillDate,
      concernId,
      categoryId: await categoryIdBySlug(tx, "fuel"),
      paymentMethod: d.paymentMethod,
    });
    const r = await tx.fuelRecord.create({
      data: {
        vehicleId: v.id,
        concernId,
        fillDate: d.fillDate,
        fuelType: d.fuelType,
        quantity: d.quantity,
        unitPrice: d.unitPrice,
        totalCost: total,
        odometer: d.odometer ?? null,
        station: d.station,
        expenseId: exp.id,
        createdById: user.id,
      },
    });
    await logActivity({ userId: user.id, action: "CREATE", entityType: "FuelRecord", entityId: r.id, description: `Fuel record ${v.registrationNo}: ${d.quantity}L, ${bdt(total)}`, ip: await clientIp() }, tx);
    return r;
  });
  return rec;
});
