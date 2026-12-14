import { z } from "zod";
import { prisma } from "@/lib/db";
import { route, parseBody } from "@/lib/api";

export const GET = route(null, async (_req, user) => {
  const [items, unread] = await Promise.all([
    prisma.notification.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, take: 15 }),
    prisma.notification.count({ where: { userId: user.id, isRead: false } }),
  ]);
  return { items, unread };
});

export const POST = route(null, async (req, user) => {
  const d = await parseBody(req, z.object({ ids: z.array(z.string()).optional(), all: z.boolean().optional() }));
  await prisma.notification.updateMany({
    where: { userId: user.id, ...(d.all ? {} : { id: { in: d.ids ?? [] } }) },
    data: { isRead: true },
  });
  return { ok: true };
});
