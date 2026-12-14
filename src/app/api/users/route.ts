import { prisma } from "@/lib/db";
import { route, parseBody } from "@/lib/api";
import { clientIp, hashPassword } from "@/lib/auth";
import { logActivity } from "@/lib/audit";
import { password, userBase, userSelect } from "@/lib/user-schemas";

export const GET = route("users.manage", async () => prisma.user.findMany({ select: userSelect, orderBy: { name: "asc" } }));

export const POST = route("users.manage", async (req, user) => {
  const d = await parseBody(req, userBase.extend({ password }));
  const { password: pw, ...rest } = d;
  const u = await prisma.user.create({
    data: { ...rest, permissions: rest.role === "EXECUTIVE" ? rest.permissions : [], passwordHash: await hashPassword(pw) },
    select: userSelect,
  });
  await logActivity({ userId: user.id, action: "CREATE", entityType: "User", entityId: u.id, description: `Created ${u.role.toLowerCase()} account for ${u.name} (${u.email})`, ip: await clientIp() });
  return u;
});
