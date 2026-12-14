import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { createSession, verifyPassword, clientIp } from "@/lib/auth";
import { logActivity } from "@/lib/audit";
import { errorResponse } from "@/lib/api";

const schema = z.object({ email: z.string().trim().toLowerCase().email("Enter a valid email"), password: z.string().min(1, "Enter your password").max(200) });
const MAX_FAILS = 5;
const LOCK_MINUTES = 15;

export async function POST(req: Request) {
  try {
    const { email, password } = schema.parse(await req.json());
    const ip = await clientIp();
    const user = await prisma.user.findUnique({ where: { email } });
    const fail = NextResponse.json({ error: "Incorrect email or password" }, { status: 401 });
    if (!user) {
      await verifyPassword(password, "$2a$12$CwTycUXWue0Thq9StjUM0uJ8.Qp6HWXyZf1V5JvU4nq6v0x2Vj2y."); // timing equaliser
      return fail;
    }
    if (!user.isActive) return NextResponse.json({ error: "This account is deactivated. Contact the administrator." }, { status: 403 });
    if (user.lockedUntil && user.lockedUntil > new Date())
      return NextResponse.json({ error: `Too many attempts. Try again after ${LOCK_MINUTES} minutes.` }, { status: 429 });
    const ok = await verifyPassword(password, user.passwordHash);
    if (!ok) {
      const fails = user.failedLogins + 1;
      await prisma.user.update({
        where: { id: user.id },
        data: { failedLogins: fails >= MAX_FAILS ? 0 : fails, lockedUntil: fails >= MAX_FAILS ? new Date(Date.now() + LOCK_MINUTES * 60000) : null },
      });
      await logActivity({ userId: user.id, action: "LOGIN_FAILED", entityType: "User", entityId: user.id, description: `Failed sign-in for ${user.email}`, ip });
      return fail;
    }
    await prisma.user.update({ where: { id: user.id }, data: { failedLogins: 0, lockedUntil: null, lastLoginAt: new Date() } });
    await prisma.session.deleteMany({ where: { userId: user.id, expiresAt: { lt: new Date() } } });
    await createSession(user.id);
    await logActivity({ userId: user.id, action: "LOGIN", entityType: "User", entityId: user.id, description: `${user.name} signed in`, ip });
    return NextResponse.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
