import Link from "next/link";
import { notFound } from "next/navigation";
import { Handshake, Receipt, CircleDollarSign, ClipboardList } from "lucide-react";
import { requirePage } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { Card, CardHeader } from "@/components/ui/card";
import { PageHeader, KV, StatCard, EmptyState } from "@/components/ui/misc";
import { ActiveBadge, PayBadge, StatusBadge } from "@/components/ui/badge";
import { EditVendorButton } from "@/components/modules/vendors";
import { bdt, compactBdt, fmtDate } from "@/lib/format";

export default async function VendorDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requirePage("vendor.view");
  const v = await prisma.vendor.findUnique({ where: { id } });
  if (!v) notFound();
  const [expenses, agg, requests] = await Promise.all([
    prisma.expense.findMany({ where: { vendorId: id }, orderBy: { expenseDate: "desc" }, take: 50, include: { concern: true, category: true, request: { select: { id: true, trackingId: true } } } }),
    prisma.expense.aggregate({ where: { vendorId: id }, _sum: { amount: true }, _count: true }),
    prisma.request.findMany({ where: { vendorId: id }, orderBy: { createdAt: "desc" }, take: 20, include: { concern: true } }),
  ]);
  const unpaid = await prisma.expense.aggregate({ where: { vendorId: id, paymentStatus: { not: "PAID" } }, _sum: { amount: true } });
  const row = { id: v.id, name: v.name, companyName: v.companyName, contactPerson: v.contactPerson, phone: v.phone, email: v.email, address: v.address, serviceCategory: v.serviceCategory, paymentInfo: v.paymentInfo, notes: v.notes, status: v.status, total: 0, count: 0, last: null };
  return (
    <>
      <PageHeader icon={Handshake} title={v.name} description={v.serviceCategory ?? undefined} back={{ href: "/vendors", label: "Vendors" }} actions={user.perms.has("vendor.manage") ? <EditVendorButton row={row} /> : undefined} />
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard dark label="Total paid" value={compactBdt(agg._sum.amount)} hint={bdt(agg._sum.amount)} icon={CircleDollarSign} />
        <StatCard label="Transactions" value={agg._count} icon={Receipt} />
        <StatCard label="Outstanding" value={bdt(unpaid._sum.amount, { decimals: false })} icon={Receipt} />
        <StatCard label="Linked requests" value={requests.length} icon={ClipboardList} />
      </div>
      <div className="grid gap-6 xl:grid-cols-3">
        <Card>
          <CardHeader icon={Handshake} title="Vendor information" action={<ActiveBadge active={v.status === "ACTIVE"} />} />
          <dl className="grid grid-cols-2 gap-4 p-5">
            <KV label="Company">{v.companyName ?? "—"}</KV>
            <KV label="Contact person">{v.contactPerson ?? "—"}</KV>
            <KV label="Phone">{v.phone ?? "—"}</KV>
            <KV label="Email">{v.email ?? "—"}</KV>
            <div className="col-span-2"><KV label="Address">{v.address ?? "—"}</KV></div>
            <div className="col-span-2"><KV label="Payment information">{v.paymentInfo ?? "—"}</KV></div>
            {v.notes && <div className="col-span-2"><KV label="Notes">{v.notes}</KV></div>}
          </dl>
        </Card>
        <Card className="xl:col-span-2">
          <CardHeader icon={Receipt} title="Transaction history" description="Latest 50 expenses with this vendor" />
          {expenses.length === 0 ? (
            <EmptyState title="No transactions yet" />
          ) : (
            <ul className="divide-y divide-neutral-100">
              {expenses.map((e) => (
                <li key={e.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3 text-sm">
                  <span className="w-24 text-neutral-500">{fmtDate(e.expenseDate)}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{e.description}</span>
                    <span className="text-xs text-neutral-500">{e.concern.name} · {e.category.name}{e.request && <> · <Link className="font-mono hover:underline" href={`/requests/${e.request.id}`}>{e.request.trackingId}</Link></>}</span>
                  </span>
                  <PayBadge status={e.paymentStatus} />
                  <span className="w-28 text-right font-semibold tabular-nums">{bdt(e.amount)}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
      {requests.length > 0 && (
        <Card className="mt-6">
          <CardHeader icon={ClipboardList} title="Requests handled by this vendor" />
          <ul className="divide-y divide-neutral-100">
            {requests.map((r) => (
              <li key={r.id}>
                <Link href={`/requests/${r.id}`} className="flex items-center gap-4 px-5 py-3 text-sm hover:bg-neutral-50">
                  <span className="font-mono text-xs text-neutral-500">{r.trackingId}</span>
                  <span className="min-w-0 flex-1 truncate font-medium">{r.title}</span>
                  <span className="text-xs text-neutral-500">{r.concern.name}</span>
                  <StatusBadge status={r.status} />
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </>
  );
}
