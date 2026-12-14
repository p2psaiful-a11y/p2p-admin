import { NextResponse } from "next/server";
import { destroySession, getCurrentUser, clientIp } from "@/lib/auth";
import { logActivity } from "@/lib/audit";

export async function POST() {
  const user = await getCurrentUser();
  if (user) await logActivity({ userId: user.id, action: "LOGOUT", entityType: "User", entityId: user.id, description: `${user.name} signed out`, ip: await clientIp() });
  await destroySession();
  return NextResponse.json({ ok: true });
}
