import { z } from "zod";
import { prisma } from "@/lib/db";
import { route, parseBody, badRequest } from "@/lib/api";
import { clientIp, hashPassword, verifyPassword } from "@/lib/auth";
import { logActivity } from "@/lib/audit";
import { password } from "@/lib/user-schemas";

export const POST = route(null, async (req, user) => {
  const d = await parseBody(req, z.object({ current: z.string().min(1, "Enter your current password"), next: password }));
  const u = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
  if (!(await verifyPassword(d.current, u.passwordHash))) throw badRequest("Current password is incorrect");
  await prisma.user.update({ where: { id: user.id }, data: { passwordHash: await hashPassword(d.next) } });
  await logActivity({ userId: user.id, action: "PASSWORD_CHANGE", entityType: "User", entityId: user.id, description: `${user.name} changed their password`, ip: await clientIp() });
  return { ok: true };
});
