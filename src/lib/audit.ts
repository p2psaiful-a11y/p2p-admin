import "server-only";
import type { Prisma, PrismaClient } from "@prisma/client";
import { prisma } from "./db";

type Tx = Prisma.TransactionClient | PrismaClient;

export async function logActivity(
  opts: {
    userId: string | null;
    action: string; // CREATE | UPDATE | DELETE | STATUS_CHANGE | APPROVE | LOGIN …
    entityType: string;
    entityId?: string | null;
    description: string;
    metadata?: Prisma.InputJsonValue;
    ip?: string | null;
  },
  tx: Tx = prisma,
) {
  await tx.activityLog.create({
    data: {
      userId: opts.userId,
      action: opts.action,
      entityType: opts.entityType,
      entityId: opts.entityId ?? null,
      description: opts.description,
      metadata: opts.metadata,
      ip: opts.ip ?? null,
    },
  });
}
