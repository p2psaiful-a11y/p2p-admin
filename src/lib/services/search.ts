import "server-only";
import { prisma } from "../db";
import type { CurrentUser } from "../auth";
import { can } from "../permissions";
import { requestScope } from "./requests";

export interface SearchHit {
  type: string;
  title: string;
  subtitle: string;
  href: string;
}

export async function globalSearch(user: CurrentUser, q: string, take = 10): Promise<SearchHit[]> {
  if (q.length < 2) return [];
  const ins = { contains: q, mode: "insensitive" as const };
  const hits: SearchHit[] = [];
  const reqs = await prisma.request.findMany({
    where: { AND: [requestScope(user), { OR: [{ trackingId: ins }, { title: ins }, { description: ins }] }] },
    include: { concern: true, category: true },
    orderBy: { createdAt: "desc" },
    take,
  });
  hits.push(...reqs.map((r) => ({ type: "Request", title: `${r.trackingId} · ${r.title}`, subtitle: `${r.concern.name} · ${r.category.name}`, href: `/requests/${r.id}` })));
  if (can(user, "vendor.view")) {
    const v = await prisma.vendor.findMany({ where: { OR: [{ name: ins }, { companyName: ins }, { serviceCategory: ins }, { phone: ins }] }, take });
    hits.push(...v.map((x) => ({ type: "Vendor", title: x.name, subtitle: x.serviceCategory ?? x.companyName ?? "", href: `/vendors/${x.id}` })));
  }
  if (can(user, "transport.view")) {
    const v = await prisma.vehicle.findMany({ where: { OR: [{ registrationNo: ins }, { model: ins }, { driverName: ins }] }, take });
    hits.push(...v.map((x) => ({ type: "Vehicle", title: x.registrationNo, subtitle: `${x.model}${x.driverName ? ` · ${x.driverName}` : ""}`, href: `/transport?tab=vehicles&q=${encodeURIComponent(x.registrationNo)}` })));
  }
  if (can(user, "inventory.view")) {
    const v = await prisma.inventoryItem.findMany({ where: { OR: [{ name: ins }, { sku: ins }] }, take });
    hits.push(...v.map((x) => ({ type: "Stock item", title: x.name, subtitle: `${x.sku} · ${x.quantityOnHand} ${x.unit} in stock`, href: `/inventory?q=${encodeURIComponent(x.name)}` })));
  }
  if (can(user, "expense.view")) {
    const v = await prisma.expense.findMany({ where: { OR: [{ refNo: ins }, { description: ins }] }, take, orderBy: { expenseDate: "desc" } });
    hits.push(...v.map((x) => ({ type: "Expense", title: `${x.refNo} · ${x.description}`, subtitle: `৳ ${Number(x.amount).toLocaleString("en-IN")}`, href: `/expenses?q=${encodeURIComponent(x.refNo)}` })));
  }
  if (can(user, "users.manage")) {
    const v = await prisma.user.findMany({ where: { OR: [{ name: ins }, { email: ins }] }, take });
    hits.push(...v.map((x) => ({ type: "User", title: x.name, subtitle: x.email, href: `/users?q=${encodeURIComponent(x.email)}` })));
  }
  return hits;
}
