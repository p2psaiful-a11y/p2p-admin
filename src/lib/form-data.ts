import "server-only";
import { prisma } from "./db";
import type { CurrentUser } from "./auth";

/** Option lists shared by the request form. Vehicles are listed for everyone (needed for transport/fuel forms). */
export async function requestFormOptions(user: CurrentUser) {
  const all = user.perms.has("request.viewAll");
  const [concerns, categories, departments, vehicles] = await Promise.all([
    prisma.concern.findMany({ where: { isActive: true, ...(!all && user.concernId ? { id: user.concernId } : {}) }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
    prisma.category.findMany({ where: { isActive: true }, orderBy: { sortOrder: "asc" } }),
    prisma.department.findMany({ where: { isActive: true }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
    prisma.vehicle.findMany({ where: { status: { not: "INACTIVE" } }, orderBy: { registrationNo: "asc" }, select: { id: true, registrationNo: true, model: true } }),
  ]);
  return {
    concerns,
    categories: categories.map((c) => ({ id: c.id, name: c.name, slug: c.slug, code: c.code, icon: c.icon, description: c.description, tracksInventory: c.tracksInventory })),
    departments,
    vehicles: vehicles.map((v) => ({ id: v.id, label: `${v.registrationNo} · ${v.model}` })),
    user: { name: user.name, concernId: user.concernId, departmentId: user.departmentId, canPickConcern: all },
  };
}
