import { z } from "zod";
import { prisma } from "@/lib/db";
import { route, parseBody, badRequest } from "@/lib/api";
import { clientIp } from "@/lib/auth";
import { zDate, zOptDate, zOptStr, zOptId, zMoney } from "@/lib/crud";
import { createExpense, categoryIdBySlug } from "@/lib/services/ledger";
import { logActivity } from "@/lib/audit";
import { bdt } from "@/lib/format";

const schema = z.object({
  vehicleId: z.string().min(1, "Select a vehicle"),
  concernId: zOptId,
  serviceDate: zDate("Service date"),
  type: z.enum(["SERVICING", "REPAIR", "PARTS", "INSPECTION"]),
  description: z.string().trim().min(3, "Describe the work").max(2000),
  partsCost: zMoney("Spare parts cost").default(0),
  labourCost: zMoney("Labour / service cost").default(0),
  vendorId: zOptId,
  odometer: z.coerce.number().int().min(0).optional().nullable(),
  nextServiceDate: zOptDate,
  paymentMethod: zOptStr(40),
});

export const POST = route("transport.manage", async (req, user) => {
  const d = await parseBody(req, schema);
  const v = await prisma.vehicle.findUnique({ where: { id: d.vehicleId } });
  if (!v) throw badRequest("Vehicle not found");
  const concernId = d.concernId || v.concernId;
  if (!concernId) throw badRequest("Select the concern this cost is charged to");
  const total = d.partsCost + d.labourCost;
  if (total <= 0) throw badRequest("Enter the parts or labour cost");
  return prisma.$transaction(async (tx) => {
    const exp = await createExpense(tx, user.id, {
      description: `${d.type === "SERVICING" ? "Servicing" : d.type === "REPAIR" ? "Repair" : d.type === "PARTS" ? "Spare parts" : "Inspection"} – ${v.registrationNo}: ${d.description.slice(0, 80)}`,
      amount: total,
      expenseDate: d.serviceDate,
      concernId,
      categoryId: await categoryIdBySlug(tx, "vehicle-maintenance"),
      vendorId: d.vendorId,
      paymentMethod: d.paymentMethod,
    });
    const m = await tx.vehicleMaintenance.create({
      data: {
        vehicleId: v.id,
        serviceDate: d.serviceDate,
        type: d.type,
        description: d.description,
        partsCost: d.partsCost,
        labourCost: d.labourCost,
        totalCost: total,
        vendorId: d.vendorId,
        odometer: d.odometer ?? null,
        nextServiceDate: d.nextServiceDate,
        expenseId: exp.id,
        createdById: user.id,
      },
    });
    if (d.nextServiceDate) await tx.vehicle.update({ where: { id: v.id }, data: { nextServiceDate: d.nextServiceDate } });
    await logActivity({ userId: user.id, action: "CREATE", entityType: "VehicleMaintenance", entityId: m.id, description: `Maintenance ${v.registrationNo}: ${bdt(total)}`, ip: await clientIp() }, tx);
    return m;
  });
});
