import { z } from "zod";
import { prisma } from "@/lib/db";
import { route, parseBody } from "@/lib/api";
import { clientIp } from "@/lib/auth";
import { logActivity } from "@/lib/audit";

const schema = z.object({
  companyName: z.string().trim().min(2).max(120),
  pendingAlertDays: z.coerce.number().int().min(1).max(90),
  billDueAlertDays: z.coerce.number().int().min(1).max(60),
  pettyCashLowBalance: z.coerce.number().min(0).max(100_000_000),
});

export const PUT = route("settings.manage", async (req, user) => {
  const d = await parseBody(req, schema);
  await prisma.$transaction(
    Object.entries(d).map(([key, value]) => prisma.setting.upsert({ where: { key }, create: { key, value }, update: { value } })),
  );
  await logActivity({ userId: user.id, action: "UPDATE", entityType: "Settings", description: `Updated system settings`, metadata: d, ip: await clientIp() });
  return d;
});
