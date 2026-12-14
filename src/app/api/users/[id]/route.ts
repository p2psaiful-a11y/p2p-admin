import { z } from "zod";
import { prisma } from "@/lib/db";
import { route, parseBody, notFound, badRequest } from "@/lib/api";
import { clientIp, hashPassword } from "@/lib/auth";
import { logActivity } from "@/lib/audit";
import { password, userBase, userSelect } from "@/lib/user-schemas";

export const PATCH = route<{ id: string }>("users.manage", async (req, user, { id }) => {
  const d = await parseBody(req, userBase.partial().extend({ password: z.union([password, z.literal("")]).optional().transform((v) => v || undefined) }));
  const existing = await prisma.user.findUnique({ where: { id } });
  if (!existing) throw notFound();
  if (id === user.id && (d.role && d.role !== existing.role)) throw badRequest("You cannot change your own role");
  if (id === user.id && d.isActive === false) throw badRequest("You cannot deactivate your own account");
  const { password: pw, ...rest } = d;
  const role = rest.role ?? existing.role;
  const u = await prisma.user.update({
    where: { id },
    data: {
      ...rest,
      permissions: role === "EXECUTIVE" ? rest.permissions ?? existing.permissions : [],
      ...(pw ? { passwordHash: await hashPassword(pw), failedLogins: 0, lockedUntil: null } : {}),
    },
    select: userSelect,
  });
  // sign the user out everywhere if access changed
  if (pw || d.isActive === false || (d.role && d.role !== existing.role)) await prisma.session.deleteMany({ where: { userId: id } });
  const changed = Object.keys(rest).filter((k) => JSON.stringify((existing as Record<string, unknown>)[k] ?? null) !== JSON.stringify((rest as Record<string, unknown>)[k] ?? null));
  if (pw) changed.push("password reset");
  await logActivity({ userId: user.id, action: "UPDATE", entityType: "User", entityId: id, description: `Updated user ${u.name}${changed.length ? ` (${changed.join(", ")})` : ""}`, ip: await clientIp() });
  return u;
});
