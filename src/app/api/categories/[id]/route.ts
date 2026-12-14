import { z } from "zod";
import { prisma } from "@/lib/db";
import { route, parseBody } from "@/lib/api";
import { clientIp } from "@/lib/auth";
import { logActivity } from "@/lib/audit";

const schema = z.object({ name: z.string().trim().min(2).max(120).optional(), description: z.string().trim().max(500).optional(), isActive: z.boolean().optional() });

export const PATCH = route<{ id: string }>("settings.manage", async (req, user, { id }) => {
  const d = await parseBody(req, schema);
  const c = await prisma.category.update({ where: { id }, data: d });
  await logActivity({ userId: user.id, action: "UPDATE", entityType: "Category", entityId: id, description: `Updated category ${c.code} ${c.name}${d.isActive !== undefined ? (d.isActive ? " (activated)" : " (deactivated)") : ""}`, ip: await clientIp() });
  return c;
});
