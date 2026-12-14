import { prisma } from "@/lib/db";
import { route, notFound } from "@/lib/api";
import { clientIp } from "@/lib/auth";
import { removeExpense } from "@/lib/services/ledger";
import { logActivity } from "@/lib/audit";
import { bdt } from "@/lib/format";

export const DELETE = route<{ id: string }>("transport.manage", async (_req, user, { id }) => {
  const r = await prisma.fuelRecord.findUnique({ where: { id }, include: { vehicle: true } });
  if (!r) throw notFound();
  await prisma.$transaction(async (tx) => {
    await tx.fuelRecord.delete({ where: { id } });
    if (r.expenseId) await removeExpense(tx, user.id, r.expenseId);
    await logActivity({ userId: user.id, action: "DELETE", entityType: "FuelRecord", entityId: id, description: `Deleted fuel record ${r.vehicle.registrationNo} (${bdt(r.totalCost)}) and its expense`, ip: await clientIp() }, tx);
  });
  return { ok: true };
});
