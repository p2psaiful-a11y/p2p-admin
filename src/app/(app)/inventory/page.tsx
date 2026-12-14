import { AlertTriangle, Boxes, History, Package, ShoppingCart, CircleDollarSign } from "lucide-react";
import { requirePage } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { Card } from "@/components/ui/card";
import { PageHeader, StatCard, Tabs } from "@/components/ui/misc";
import { AddItemButton, ItemsTable, MovesTable, PurchaseButton, PurchasesTable, StockMoveButton } from "@/components/modules/inventory";
import { OPEN_STATUSES } from "@/lib/status";
import { compactBdt } from "@/lib/format";

export const metadata = { title: "Purchase & Inventory" };

export default async function InventoryPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const user = await requirePage("inventory.view");
  const manage = user.perms.has("inventory.manage");
  const tab = ["items", "purchases", "movements"].includes(sp.tab ?? "") ? sp.tab! : "items";
  const invCats = await prisma.category.findMany({ where: { tracksInventory: true }, orderBy: { sortOrder: "asc" } });
  const catFilter = invCats.find((c) => c.slug === sp.category);
  const [items, concerns, vendors, allCats, purchaseAgg] = await Promise.all([
    prisma.inventoryItem.findMany({ orderBy: { name: "asc" }, include: { category: true } }),
    prisma.concern.findMany({ where: { isActive: true }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
    prisma.vendor.findMany({ where: { status: "ACTIVE" }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
    prisma.category.findMany({ where: { isActive: true }, orderBy: { sortOrder: "asc" }, select: { id: true, name: true, tracksInventory: true } }),
    prisma.purchase.aggregate({ _sum: { totalAmount: true }, _count: true }),
  ]);
  const rows = items
    .filter((i) => !catFilter || i.categoryId === catFilter.id)
    .map((i) => ({ id: i.id, name: i.name, sku: i.sku, categoryId: i.categoryId, category: i.category.name, unit: i.unit, qty: i.quantityOnHand, reorderLevel: i.reorderLevel, unitCost: Number(i.unitCost), isActive: i.isActive }));
  const low = rows.filter((r) => r.isActive && r.qty <= r.reorderLevel);
  const value = rows.reduce((s, r) => s + r.qty * r.unitCost, 0);
  const allRows = items.map((i) => ({ id: i.id, name: i.name, sku: i.sku, categoryId: i.categoryId, category: i.category.name, unit: i.unit, qty: i.quantityOnHand, reorderLevel: i.reorderLevel, unitCost: Number(i.unitCost), isActive: i.isActive }));

  let body: React.ReactNode;
  if (tab === "purchases") {
    const ps = await prisma.purchase.findMany({ orderBy: { purchaseDate: "desc" }, take: 1000, include: { vendor: true, concern: true, category: true, items: true, request: { select: { id: true, trackingId: true } }, createdBy: { select: { name: true } } } });
    body = (
      <Card>
        <PurchasesTable rows={ps.map((p) => ({ id: p.id, refNo: p.refNo, date: p.purchaseDate.toISOString(), vendor: p.vendor?.name ?? "—", concern: p.concern.name, category: p.category.name, items: p.items.map((i) => `${i.description} ×${i.quantity}`).join(", "), total: Number(p.totalAmount), paymentStatus: p.paymentStatus, request: p.request, by: p.createdBy.name }))} />
      </Card>
    );
  } else if (tab === "movements") {
    const ms = await prisma.stockMovement.findMany({ orderBy: { createdAt: "desc" }, take: 1000, include: { item: true, concern: true, createdBy: { select: { name: true } } } });
    body = (
      <Card>
        <MovesTable rows={ms.map((m) => ({ id: m.id, date: m.createdAt.toISOString(), item: m.item.name, unit: m.item.unit, type: m.type, quantity: m.quantity, balance: m.balanceAfter, concern: m.concern?.name ?? "—", note: m.note ?? "", by: m.createdBy.name }))} />
      </Card>
    );
  } else {
    body = (
      <>
        {low.length > 0 && (
          <div className="mb-4 flex items-start gap-2 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900 ring-1 ring-inset ring-amber-200">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
            <span>
              <b>{low.length} item{low.length > 1 ? "s" : ""} at or below the low-stock level:</b> {low.map((l) => `${l.name} (${l.qty} ${l.unit})`).join(", ")}
            </span>
          </div>
        )}
        <Card>
          <ItemsTable rows={rows} categories={invCats.map((c) => ({ id: c.id, name: c.name }))} canManage={manage} initialQuery={sp.q} />
        </Card>
      </>
    );
  }

  const openReqs = manage ? await prisma.request.findMany({ where: { status: { in: OPEN_STATUSES }, categoryId: { in: invCats.map((c) => c.id) } }, orderBy: { createdAt: "desc" }, take: 100, select: { id: true, trackingId: true, title: true } }) : [];

  return (
    <>
      <PageHeader
        icon={ShoppingCart}
        title="Purchase & Inventory"
        description={catFilter ? `${catFilter.name} stock` : "Office supplies, stationery and cleaning materials"}
        actions={
          manage ? (
            <>
              <AddItemButton categories={invCats.map((c) => ({ id: c.id, name: c.name }))} />
              <StockMoveButton items={allRows} concerns={concerns} />
              <PurchaseButton items={allRows} concerns={concerns} vendors={vendors} categories={allCats} requests={openReqs.map((r) => ({ id: r.id, label: `${r.trackingId} · ${r.title}` }))} />
            </>
          ) : undefined
        }
      />
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard dark label="Stock items" value={rows.length} icon={Package} />
        <StatCard label="Low / out of stock" value={low.length} icon={AlertTriangle} href="/inventory" />
        <StatCard label="Stock value" value={compactBdt(value)} icon={Boxes} />
        <StatCard label="Purchases" value={purchaseAgg._count} hint={compactBdt(purchaseAgg._sum.totalAmount)} icon={CircleDollarSign} href="/inventory?tab=purchases" />
      </div>
      <Tabs
        active={tab}
        tabs={[
          { key: "items", label: "Stock", icon: Package, href: "/inventory" },
          { key: "purchases", label: "Purchases", icon: ShoppingCart, href: "/inventory?tab=purchases" },
          { key: "movements", label: "Stock history", icon: History, href: "/inventory?tab=movements" },
        ]}
      />
      {catFilter && tab === "items" && (
        <div className="mb-3 flex gap-2">
          {invCats.map((c) => (
            <a key={c.id} href={`/inventory?category=${c.slug}`} className={`rounded-full px-3 py-1 text-xs font-medium ring-1 ring-inset ${c.id === catFilter.id ? "bg-neutral-950 text-white ring-neutral-950" : "bg-white text-neutral-600 ring-neutral-200"}`}>{c.name}</a>
          ))}
          <a href="/inventory" className="rounded-full px-3 py-1 text-xs font-medium text-neutral-500 ring-1 ring-inset ring-neutral-200">All</a>
        </div>
      )}
      {body}
    </>
  );
}
