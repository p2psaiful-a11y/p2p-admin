import Link from "next/link";
import { Car, CarFront, Fuel, Route, Wrench, AlertTriangle, CircleDollarSign } from "lucide-react";
import { requirePage } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { Card } from "@/components/ui/card";
import { PageHeader, StatCard, Tabs, EmptyState } from "@/components/ui/misc";
import { StatusBadge } from "@/components/ui/badge";
import { LinkButton } from "@/components/ui/button";
import { AddFuelButton, AddMaintenanceButton, AddVehicleButton, FuelTable, MaintenanceTable, VehiclesTable } from "@/components/modules/transport";
import { compactBdt, fmtDate, fmtDateTime, dhakaMonthStart, dhakaNow } from "@/lib/format";

export const metadata = { title: "Transport & Vehicles" };

export default async function TransportPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const user = await requirePage("transport.view");
  const manage = user.perms.has("transport.manage");
  const tab = ["vehicles", "fuel", "maintenance", "trips"].includes(sp.tab ?? "") ? sp.tab! : "vehicles";
  const { year, month0 } = dhakaNow();
  const ms = dhakaMonthStart(year, month0);
  const [vehicles, concerns, vendors, fuelByV, maintByV, fuelMonth, maintMonth] = await Promise.all([
    prisma.vehicle.findMany({ orderBy: { registrationNo: "asc" }, include: { concern: true } }),
    prisma.concern.findMany({ where: { isActive: true }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
    prisma.vendor.findMany({ where: { status: "ACTIVE" }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
    prisma.fuelRecord.groupBy({ by: ["vehicleId"], _sum: { totalCost: true } }),
    prisma.vehicleMaintenance.groupBy({ by: ["vehicleId"], _sum: { totalCost: true } }),
    prisma.fuelRecord.aggregate({ where: { fillDate: { gte: ms } }, _sum: { totalCost: true, quantity: true } }),
    prisma.vehicleMaintenance.aggregate({ where: { serviceDate: { gte: ms } }, _sum: { totalCost: true } }),
  ]);
  const vOpts = vehicles.map((v) => ({ id: v.id, label: `${v.registrationNo} · ${v.model}`, fuelType: v.fuelType }));
  const soon = Date.now() + 14 * 86400000;
  const due = vehicles.filter((v) => v.status !== "INACTIVE" && v.nextServiceDate && v.nextServiceDate.getTime() < soon);

  let body: React.ReactNode;
  let actions: React.ReactNode = null;
  if (tab === "fuel") {
    const recs = await prisma.fuelRecord.findMany({ orderBy: [{ fillDate: "desc" }], take: 2000, include: { vehicle: true, concern: true } });
    // km per litre from previous fill of the same vehicle
    const prevOdo = new Map<string, number>();
    const kmpl = new Map<string, number | null>();
    for (const r of [...recs].reverse()) {
      const p = prevOdo.get(r.vehicleId);
      kmpl.set(r.id, p && r.odometer && r.odometer > p ? (r.odometer - p) / Number(r.quantity) : null);
      if (r.odometer) prevOdo.set(r.vehicleId, r.odometer);
    }
    if (manage) actions = <AddFuelButton vehicles={vOpts} concerns={concerns} />;
    body = (
      <Card>
        <FuelTable canManage={manage} vehicles={vOpts} rows={recs.map((r) => ({ id: r.id, date: r.fillDate.toISOString(), vehicle: r.vehicle.registrationNo, vehicleId: r.vehicleId, concern: r.concern?.name ?? "—", fuelType: r.fuelType, litres: Number(r.quantity), rate: Number(r.unitPrice), total: Number(r.totalCost), odometer: r.odometer, station: r.station, kmPerL: kmpl.get(r.id) ?? null }))} />
      </Card>
    );
  } else if (tab === "maintenance") {
    const recs = await prisma.vehicleMaintenance.findMany({ orderBy: { serviceDate: "desc" }, include: { vehicle: true, vendor: true } });
    if (manage) actions = <AddMaintenanceButton vehicles={vOpts} vendors={vendors} concerns={concerns} />;
    body = (
      <Card>
        <MaintenanceTable canManage={manage} vehicles={vOpts} rows={recs.map((r) => ({ id: r.id, date: r.serviceDate.toISOString(), vehicle: r.vehicle.registrationNo, vehicleId: r.vehicleId, type: r.type, description: r.description, provider: r.vendor?.name ?? "—", parts: Number(r.partsCost), labour: Number(r.labourCost), total: Number(r.totalCost), next: r.nextServiceDate?.toISOString() ?? null }))} />
      </Card>
    );
  } else if (tab === "trips") {
    const cat = await prisma.category.findUnique({ where: { slug: "transport" } });
    const trips = await prisma.request.findMany({ where: { categoryId: cat?.id }, orderBy: { createdAt: "desc" }, take: 100, include: { concern: true, requester: { select: { name: true } } } });
    actions = user.perms.has("request.create") ? <LinkButton href="/requests/new?category=transport"><Route /> Request a vehicle</LinkButton> : null;
    body = (
      <Card>
        {trips.length === 0 ? (
          <EmptyState title="No vehicle requests yet" />
        ) : (
          <ul className="divide-y divide-neutral-100">
            {trips.map((t) => {
              const d = (t.details ?? {}) as Record<string, string>;
              const v = vehicles.find((x) => x.id === d.vehicleId);
              return (
                <li key={t.id}>
                  <Link href={`/requests/${t.id}`} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3 hover:bg-neutral-50">
                    <span className="font-mono text-xs text-neutral-500">{t.trackingId}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{d.destination ?? t.title}</span>
                      <span className="block truncate text-xs text-neutral-500">{d.purpose} · {d.passengers ?? "?"} passengers · {t.concern.name} · {t.requester.name}</span>
                    </span>
                    <span className="text-xs text-neutral-600">{d.travelDateTime ? fmtDateTime(d.travelDateTime) : fmtDate(t.requiredDate)}</span>
                    <span className="w-44 truncate text-xs text-neutral-600">{v ? v.registrationNo : "Vehicle not allocated"}{d.driver ? ` · ${d.driver}` : ""}</span>
                    <StatusBadge status={t.status} />
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    );
  } else {
    if (manage) actions = <AddVehicleButton concerns={concerns} />;
    body = (
      <>
        {due.length > 0 && (
          <div className="mb-4 flex items-start gap-2 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900 ring-1 ring-inset ring-amber-200">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" /> <span><b>Servicing due soon:</b> {due.map((v) => `${v.registrationNo} (${fmtDate(v.nextServiceDate)})`).join(", ")}</span>
          </div>
        )}
        <Card>
          <VehiclesTable
            canManage={manage}
            concerns={concerns}
            initialQuery={sp.q}
            rows={vehicles.map((v) => ({ id: v.id, registrationNo: v.registrationNo, model: v.model, vehicleType: v.vehicleType, fuelType: v.fuelType, seatCapacity: v.seatCapacity, concernId: v.concernId, concern: v.concern?.name ?? "Pool", driverName: v.driverName, driverPhone: v.driverPhone, status: v.status, nextServiceDate: v.nextServiceDate?.toISOString() ?? null, notes: v.notes, fuelCost: Number(fuelByV.find((f) => f.vehicleId === v.id)?._sum.totalCost ?? 0), maintCost: Number(maintByV.find((f) => f.vehicleId === v.id)?._sum.totalCost ?? 0), serviceDue: !!v.nextServiceDate && v.nextServiceDate.getTime() < soon }))}
          />
        </Card>
      </>
    );
  }

  return (
    <>
      <PageHeader icon={Car} title="Transport & Vehicles" description="Vehicles, trips, fuel consumption and vehicle maintenance" actions={actions} />
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard dark label="Vehicles" value={vehicles.filter((v) => v.status !== "INACTIVE").length} hint={`${vehicles.filter((v) => v.status === "AVAILABLE").length} available`} icon={CarFront} />
        <StatCard label="Fuel this month" value={compactBdt(fuelMonth._sum.totalCost)} hint={`${Number(fuelMonth._sum.quantity ?? 0).toFixed(0)} litres`} icon={Fuel} href="/transport?tab=fuel" />
        <StatCard label="Maintenance this month" value={compactBdt(maintMonth._sum.totalCost)} icon={Wrench} href="/transport?tab=maintenance" />
        <StatCard label="Servicing due (14 days)" value={due.length} icon={CircleDollarSign} />
      </div>
      <Tabs
        active={tab}
        tabs={[
          { key: "vehicles", label: "Vehicles", icon: CarFront, href: "/transport" },
          { key: "trips", label: "Trips / requests", icon: Route, href: "/transport?tab=trips" },
          { key: "fuel", label: "Fuel", icon: Fuel, href: "/transport?tab=fuel" },
          { key: "maintenance", label: "Maintenance", icon: Wrench, href: "/transport?tab=maintenance" },
        ]}
      />
      {body}
    </>
  );
}
