import "server-only";
import { prisma } from "./db";

export interface AppSettings {
  companyName: string;
  pendingAlertDays: number;
  billDueAlertDays: number;
  pettyCashLowBalance: number;
}

export const DEFAULT_SETTINGS: AppSettings = {
  companyName: "P2P Company",
  pendingAlertDays: 3,
  billDueAlertDays: 5,
  pettyCashLowBalance: 10000,
};

export async function getSettings(): Promise<AppSettings> {
  const rows = await prisma.setting.findMany();
  const out: Record<string, unknown> = { ...DEFAULT_SETTINGS };
  for (const r of rows) out[r.key] = r.value;
  return out as unknown as AppSettings;
}
