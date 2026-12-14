import { prisma } from "@/lib/db";
import { route, notFound } from "@/lib/api";
import { clientIp } from "@/lib/auth";
import { removeExpense } from "@/lib/services/ledger";
import { logActivity } from "@/lib/audit";
import { bdt } from "@/lib/format";

export const DELETE = route<{ id: string }>("transport.manage", async (_req, user, { id }) => {
  const r = await prisma.vehicleMaintenance.findUnique({ where: { id }, include: { vehicle: true } });
  if (!r) throw notFound();
  await prisma.$transaction(async (tx) => {
    await tx.vehicleMaintenance.delete({ where: { id } });
    if (r.expenseId) await removeExpense(tx, user.id, r.expenseId);
    await logActivity({ userId: user.id, action: "DELETE", entityType: "VehicleMaintenance", entityId: id, description: `Deleted maintenance record ${r.vehicle.registrationNo} (${bdt(r.totalCost)}) and its expense`, ip: await clientIp() }, tx);
  });
  return { ok: true };
});
