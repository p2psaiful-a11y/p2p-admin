import { Handshake, CircleDollarSign, CheckCircle2, Receipt } from "lucide-react";
import { requirePage } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { Card } from "@/components/ui/card";
import { PageHeader, StatCard } from "@/components/ui/misc";
import { AddVendorButton, VendorsTable } from "@/components/modules/vendors";
import { compactBdt } from "@/lib/format";

export const metadata = { title: "Vendors" };

export default async function VendorsPage({ searchParams }: { searchParams: Promise<{ new?: string }> }) {
  const sp = await searchParams;
  const user = await requirePage("vendor.view");
  const [vendors, agg] = await Promise.all([
    prisma.vendor.findMany({ orderBy: { name: "asc" } }),
    prisma.expense.groupBy({ by: ["vendorId"], where: { vendorId: { not: null } }, _sum: { amount: true }, _count: true, _max: { expenseDate: true } }),
  ]);
  const rows = vendors.map((v) => {
    const a = agg.find((x) => x.vendorId === v.id);
    return { id: v.id, name: v.name, companyName: v.companyName, contactPerson: v.contactPerson, phone: v.phone, email: v.email, address: v.address, serviceCategory: v.serviceCategory, paymentInfo: v.paymentInfo, notes: v.notes, status: v.status, total: Number(a?._sum.amount ?? 0), count: a?._count ?? 0, last: a?._max.expenseDate?.toISOString() ?? null };
  });
  const total = rows.reduce((s, r) => s + r.total, 0);
  return (
    <>
      <PageHeader icon={Handshake} title="Vendors" description="Suppliers and service providers linked to purchases and expenses" actions={user.perms.has("vendor.manage") ? <AddVendorButton defaultOpen={sp.new === "1"} /> : undefined} />
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard dark label="Vendors" value={rows.length} icon={Handshake} />
        <StatCard label="Active" value={rows.filter((r) => r.status === "ACTIVE").length} icon={CheckCircle2} />
        <StatCard label="Total paid to vendors" value={compactBdt(total)} icon={CircleDollarSign} />
        <StatCard label="Transactions" value={rows.reduce((s, r) => s + r.count, 0)} icon={Receipt} />
      </div>
      <Card>
        <VendorsTable rows={rows} canManage={user.perms.has("vendor.manage")} />
      </Card>
    </>
  );
}
