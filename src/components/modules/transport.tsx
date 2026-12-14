"use client";
import { Car, Fuel, Wrench } from "lucide-react";
import { FormButton } from "@/components/ui/form-button";
import { DataTable } from "@/components/ui/data-table";
import { Badge } from "@/components/ui/badge";
import { RowActions } from "./row-actions";
import { PAYMENT_METHODS, opts, type Opt } from "./common";
import { bdt, fmtDate, isoDate } from "@/lib/format";
import { cn } from "@/lib/cn";

export interface VehicleRow { id: string; registrationNo: string; model: string; vehicleType: string; fuelType: string; seatCapacity: number | null; concernId: string | null; concern: string; driverName: string | null; driverPhone: string | null; status: string; nextServiceDate: string | null; notes: string | null; fuelCost: number; maintCost: number; serviceDue: boolean }
const STATUS = ["AVAILABLE", "ON_TRIP", "IN_MAINTENANCE", "INACTIVE"].map((s) => ({ value: s, label: s.replace("_", " ").toLowerCase().replace(/^\w/, (c) => c.toUpperCase()) }));
const FUELS = ["Octane", "Petrol", "Diesel", "CNG", "LPG", "Hybrid", "Electric"].map((f) => ({ value: f, label: f }));

const vehicleFields = (concerns: Opt[]) => [
  { name: "registrationNo", label: "Registration number", required: true, placeholder: "Dhaka Metro-GA-11-2345" },
  { name: "model", label: "Model", required: true, placeholder: "Toyota Axio" },
  { name: "vehicleType", label: "Type", type: "select" as const, required: true, options: ["Car", "Microbus", "Jeep", "Pickup", "Truck", "Motorcycle", "Bus"].map((v) => ({ value: v, label: v })) },
  { name: "fuelType", label: "Fuel type", type: "select" as const, required: true, options: FUELS },
  { name: "seatCapacity", label: "Seats", type: "number" as const },
  { name: "concernId", label: "Concern", type: "select" as const, options: opts(concerns), placeholder: "Pool vehicle" },
  { name: "driverName", label: "Driver name" },
  { name: "driverPhone", label: "Driver phone" },
  { name: "status", label: "Status", type: "select" as const, required: true, options: STATUS },
  { name: "nextServiceDate", label: "Next servicing date", type: "date" as const },
  { name: "notes", label: "Notes", type: "textarea" as const },
];

export function AddVehicleButton({ concerns }: { concerns: Opt[] }) {
  return (
    <FormButton variant="secondary" title="Add vehicle" icon={Car} endpoint="/api/vehicles" successMessage="Vehicle added" initial={{ vehicleType: "Car", fuelType: "Octane", status: "AVAILABLE" }} fields={vehicleFields(concerns)}>
      <Car /> Add vehicle
    </FormButton>
  );
}

export function VehiclesTable({ rows, concerns, canManage, initialQuery }: { rows: VehicleRow[]; concerns: Opt[]; canManage: boolean; initialQuery?: string }) {
  return (
    <DataTable
      rows={rows}
      initialQuery={initialQuery}
      searchText={(r) => `${r.registrationNo} ${r.model} ${r.driverName ?? ""} ${r.concern}`}
      filters={[{ key: "status", label: "Status", options: STATUS, match: (r, v) => r.status === v }]}
      empty={{ title: "No vehicles registered" }}
      columns={[
        { key: "registrationNo", label: "Vehicle", render: (r) => <span><span className="block font-medium text-neutral-900">{r.registrationNo}</span><span className="text-xs text-neutral-500">{r.model} · {r.vehicleType} · {r.fuelType}</span></span> },
        { key: "concern", label: "Concern", hideOnMobile: true },
        { key: "driverName", label: "Driver", hideOnMobile: true, render: (r) => (r.driverName ? <span>{r.driverName}<span className="block text-xs text-neutral-500">{r.driverPhone}</span></span> : "—") },
        { key: "status", label: "Status", render: (r) => <Badge className={r.status === "AVAILABLE" ? "bg-neutral-900 text-white ring-neutral-900" : r.status === "IN_MAINTENANCE" ? "bg-amber-50 text-amber-800 ring-amber-200" : undefined}>{STATUS.find((s) => s.value === r.status)?.label}</Badge> },
        { key: "nextServiceDate", label: "Next service", sortValue: (r) => r.nextServiceDate, render: (r) => <span className={cn(r.serviceDue && "font-semibold text-red-600")}>{fmtDate(r.nextServiceDate)}</span> },
        { key: "fuelCost", label: "Fuel cost", align: "right", hideOnMobile: true, render: (r) => bdt(r.fuelCost, { decimals: false }) },
        { key: "maintCost", label: "Maintenance", align: "right", hideOnMobile: true, render: (r) => bdt(r.maintCost, { decimals: false }) },
        {
          key: "actions",
          label: "",
          render: (r) =>
            canManage ? (
              <RowActions
                edit={{ title: `Edit ${r.registrationNo}`, icon: Car, endpoint: `/api/vehicles/${r.id}`, fields: vehicleFields(concerns), initial: { ...r, concernId: r.concernId ?? "", nextServiceDate: r.nextServiceDate ? isoDate(r.nextServiceDate) : "", seatCapacity: r.seatCapacity ?? "", driverName: r.driverName ?? "", driverPhone: r.driverPhone ?? "", notes: r.notes ?? "" } }}
                del={{ endpoint: `/api/vehicles/${r.id}`, label: r.registrationNo, message: "Vehicles with fuel or maintenance history cannot be deleted; set them Inactive instead." }}
              />
            ) : null,
        },
      ]}
    />
  );
}

export function AddFuelButton({ vehicles, concerns }: { vehicles: { id: string; label: string; fuelType: string }[]; concerns: Opt[] }) {
  return (
    <FormButton
      title="Record fuel purchase"
      description="Creates a fuel record and an expense entry"
      icon={Fuel}
      endpoint="/api/fuel"
      successMessage="Fuel record saved"
      initial={{ fillDate: isoDate(new Date()), fuelType: "Octane", paymentMethod: "Cash" }}
      fields={[
        { name: "vehicleId", label: "Vehicle", type: "select", required: true, options: vehicles.map((v) => ({ value: v.id, label: v.label })) },
        { name: "fillDate", label: "Date", type: "date", required: true },
        { name: "fuelType", label: "Fuel type", type: "select", required: true, options: FUELS },
        { name: "quantity", label: "Quantity (litres)", type: "number", required: true },
        { name: "unitPrice", label: "Price per litre (৳)", type: "number", required: true },
        { name: "odometer", label: "Odometer (km)", type: "number" },
        { name: "station", label: "Filling station" },
        { name: "concernId", label: "Charge to concern", type: "select", options: opts(concerns), placeholder: "Vehicle’s own concern" },
        { name: "paymentMethod", label: "Payment method", type: "select", options: PAYMENT_METHODS },
      ]}
    >
      <Fuel /> Add fuel record
    </FormButton>
  );
}

export interface FuelRow { id: string; date: string; vehicle: string; vehicleId: string; concern: string; fuelType: string; litres: number; rate: number; total: number; odometer: number | null; station: string | null; kmPerL: number | null }
export function FuelTable({ rows, vehicles, canManage }: { rows: FuelRow[]; vehicles: { id: string; label: string }[]; canManage: boolean }) {
  return (
    <DataTable
      rows={rows}
      pageSize={15}
      searchText={(r) => `${r.vehicle} ${r.station ?? ""} ${r.concern}`}
      filters={[{ key: "v", label: "Vehicle", options: vehicles.map((v) => ({ value: v.id, label: v.label })), match: (r, v) => r.vehicleId === v }]}
      empty={{ title: "No fuel records yet" }}
      columns={[
        { key: "date", label: "Date", render: (r) => fmtDate(r.date) },
        { key: "vehicle", label: "Vehicle", render: (r) => <span className="font-medium text-neutral-900">{r.vehicle}</span> },
        { key: "concern", label: "Concern", hideOnMobile: true },
        { key: "fuelType", label: "Fuel", hideOnMobile: true },
        { key: "litres", label: "Litres", align: "right" },
        { key: "rate", label: "Rate", align: "right", hideOnMobile: true, render: (r) => bdt(r.rate) },
        { key: "total", label: "Cost", align: "right", render: (r) => <span className="font-semibold">{bdt(r.total)}</span> },
        { key: "odometer", label: "Odometer", align: "right", hideOnMobile: true, render: (r) => (r.odometer ? r.odometer.toLocaleString("en-IN") : "—") },
        { key: "kmPerL", label: "km/L", align: "right", hideOnMobile: true, render: (r) => (r.kmPerL ? r.kmPerL.toFixed(1) : "—") },
        { key: "actions", label: "", render: (r) => (canManage ? <RowActions del={{ endpoint: `/api/fuel/${r.id}`, label: "fuel record", message: "The fuel record and its expense entry will be deleted." }} /> : null) },
      ]}
    />
  );
}

export function AddMaintenanceButton({ vehicles, vendors, concerns }: { vehicles: { id: string; label: string }[]; vendors: Opt[]; concerns: Opt[] }) {
  return (
    <FormButton
      title="Record vehicle maintenance"
      description="Creates a maintenance record and an expense entry"
      icon={Wrench}
      endpoint="/api/maintenance"
      successMessage="Maintenance record saved"
      initial={{ serviceDate: isoDate(new Date()), type: "SERVICING", partsCost: "0", labourCost: "0", paymentMethod: "Bank Transfer" }}
      fields={[
        { name: "vehicleId", label: "Vehicle", type: "select", required: true, options: vehicles.map((v) => ({ value: v.id, label: v.label })) },
        { name: "serviceDate", label: "Service date", type: "date", required: true },
        { name: "type", label: "Work type", type: "select", required: true, options: [{ value: "SERVICING", label: "Servicing" }, { value: "REPAIR", label: "Repair" }, { value: "PARTS", label: "Spare parts" }, { value: "INSPECTION", label: "Inspection / fitness" }] },
        { name: "vendorId", label: "Service provider", type: "select", options: opts(vendors) },
        { name: "description", label: "Work done / repair details", type: "textarea", required: true },
        { name: "partsCost", label: "Spare parts cost (৳)", type: "number" },
        { name: "labourCost", label: "Labour / service cost (৳)", type: "number" },
        { name: "odometer", label: "Odometer (km)", type: "number" },
        { name: "nextServiceDate", label: "Next servicing date", type: "date" },
        { name: "concernId", label: "Charge to concern", type: "select", options: opts(concerns), placeholder: "Vehicle’s own concern" },
        { name: "paymentMethod", label: "Payment method", type: "select", options: PAYMENT_METHODS },
      ]}
    >
      <Wrench /> Add maintenance
    </FormButton>
  );
}

export interface MaintRow { id: string; date: string; vehicle: string; vehicleId: string; type: string; description: string; provider: string; parts: number; labour: number; total: number; next: string | null }
export function MaintenanceTable({ rows, vehicles, canManage }: { rows: MaintRow[]; vehicles: { id: string; label: string }[]; canManage: boolean }) {
  return (
    <DataTable
      rows={rows}
      pageSize={15}
      searchText={(r) => `${r.vehicle} ${r.description} ${r.provider}`}
      filters={[
        { key: "v", label: "Vehicle", options: vehicles.map((v) => ({ value: v.id, label: v.label })), match: (r, v) => r.vehicleId === v },
        { key: "t", label: "Type", options: [{ value: "SERVICING", label: "Servicing" }, { value: "REPAIR", label: "Repair" }, { value: "PARTS", label: "Spare parts" }, { value: "INSPECTION", label: "Inspection" }], match: (r, v) => r.type === v },
      ]}
      empty={{ title: "No maintenance records yet" }}
      columns={[
        { key: "date", label: "Date", render: (r) => fmtDate(r.date) },
        { key: "vehicle", label: "Vehicle", render: (r) => <span className="font-medium text-neutral-900">{r.vehicle}</span> },
        { key: "type", label: "Type", render: (r) => <Badge>{r.type.charAt(0) + r.type.slice(1).toLowerCase()}</Badge> },
        { key: "description", label: "Work done", render: (r) => <span className="line-clamp-1 max-w-[260px]">{r.description}</span> },
        { key: "provider", label: "Provider", hideOnMobile: true },
        { key: "parts", label: "Parts", align: "right", hideOnMobile: true, render: (r) => bdt(r.parts, { decimals: false }) },
        { key: "total", label: "Total", align: "right", render: (r) => <span className="font-semibold">{bdt(r.total)}</span> },
        { key: "next", label: "Next service", hideOnMobile: true, render: (r) => fmtDate(r.next) },
        { key: "actions", label: "", render: (r) => (canManage ? <RowActions del={{ endpoint: `/api/maintenance/${r.id}`, label: "maintenance record", message: "The record and its expense entry will be deleted." }} /> : null) },
      ]}
    />
  );
}
