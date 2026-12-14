import { NextResponse } from "next/server";
import { runAlerts } from "@/lib/services/alerts";

/** Call from a scheduler (e.g. cron every hour) with header: Authorization: Bearer $CRON_SECRET */
export async function POST(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  await runAlerts(true);
  return NextResponse.json({ ok: true });
}
