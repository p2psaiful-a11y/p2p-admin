/**
 * Base seed (safe for production): categories, default settings and the first Admin account.
 *   npm run db:seed
 * Admin credentials come from ADMIN_EMAIL / ADMIN_PASSWORD / ADMIN_NAME.
 * Demo data lives in prisma/seed-demo.ts and is only loaded on request.
 */
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { CATEGORY_DEFS } from "../src/lib/categories";

const prisma = new PrismaClient();

export async function seedBase() {
  for (const [i, c] of CATEGORY_DEFS.entries()) {
    await prisma.category.upsert({
      where: { slug: c.slug },
      create: { code: c.code, slug: c.slug, name: c.name, icon: c.icon, description: c.description, tracksInventory: !!c.tracksInventory, sortOrder: i + 1 },
      update: { code: c.code, icon: c.icon, tracksInventory: !!c.tracksInventory, sortOrder: i + 1 },
    });
  }
  const defaults: Record<string, unknown> = { companyName: "P2P Company", pendingAlertDays: 3, billDueAlertDays: 5, pettyCashLowBalance: 10000 };
  for (const [key, value] of Object.entries(defaults)) {
    await prisma.setting.upsert({ where: { key }, create: { key, value: value as never }, update: {} });
  }
  const email = (process.env.ADMIN_EMAIL || "admin@p2p.local").toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  const existing = await prisma.user.findUnique({ where: { email } });
  if (!existing) {
    if (!password) throw new Error("Set ADMIN_PASSWORD in .env to create the first admin account");
    await prisma.user.create({
      data: { name: process.env.ADMIN_NAME || "System Administrator", email, role: "ADMIN", passwordHash: await bcrypt.hash(password, 12), designation: "Head of Administration" },
    });
    console.log(`Created admin account ${email}`);
  }
  console.log("Base data ready (16 categories, settings).");
}

if (require.main === module) {
  seedBase()
    .then(() => prisma.$disconnect())
    .catch(async (e) => {
      console.error(e);
      await prisma.$disconnect();
      process.exit(1);
    });
}
