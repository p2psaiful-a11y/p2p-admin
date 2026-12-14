import "server-only";
import type { Prisma } from "@prisma/client";
import { dhakaNow } from "./format";

/** Next tracking ID, e.g. P2P-ADM-2026-0001. Must run inside a transaction. */
export async function nextTrackingId(tx: Prisma.TransactionClient) {
  const { year } = dhakaNow();
  const row = await tx.requestCounter.upsert({
    where: { year },
    create: { year, last: 1 },
    update: { last: { increment: 1 } },
  });
  return `P2P-ADM-${year}-${String(row.last).padStart(4, "0")}`;
}

/** Short unique reference for expenses / purchases, e.g. EXP-2612-7F3K9 */
export function shortRef(prefix: string) {
  const { year, month0 } = dhakaNow();
  const rand = Math.random().toString(36).slice(2, 7).toUpperCase();
  return `${prefix}-${String(year).slice(2)}${String(month0 + 1).padStart(2, "0")}-${rand}`;
}
