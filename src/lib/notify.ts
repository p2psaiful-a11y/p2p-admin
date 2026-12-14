import "server-only";
import type { Prisma, PrismaClient, Role } from "@prisma/client";
import { prisma } from "./db";

type Tx = Prisma.TransactionClient | PrismaClient;

export async function notifyUsers(
  userIds: string[],
  n: { type: string; title: string; message: string; link?: string; dedupeKey?: string },
  tx: Tx = prisma,
) {
  const ids = [...new Set(userIds)];
  if (!ids.length) return;
  await tx.notification.createMany({
    data: ids.map((userId) => ({ userId, ...n })),
    skipDuplicates: true,
  });
}

export async function notifyRoles(roles: Role[], n: Parameters<typeof notifyUsers>[1], exceptUserId?: string, tx: Tx = prisma) {
  const users = await tx.user.findMany({ where: { role: { in: roles }, isActive: true }, select: { id: true } });
  await notifyUsers(
    users.map((u) => u.id).filter((id) => id !== exceptUserId),
    n,
    tx,
  );
}
