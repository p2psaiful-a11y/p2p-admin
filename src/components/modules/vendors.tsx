"use client";
import Link from "next/link";
import { Handshake } from "lucide-react";
import { FormButton } from "@/components/ui/form-button";
import { DataTable } from "@/components/ui/data-table";
import { ActiveBadge } from "@/components/ui/badge";
import { RowActions } from "./row-actions";
import { bdt, fmtDate } from "@/lib/format";

export const vendorFields = [
  { name: "name", label: "Vendor name", required: true },
  { name: "companyName", label: "Company name" },
  { name: "contactPerson", label: "Contact person" },
  { name: "phone", label: "Phone number" },
  { name: "email", label: "Email", type: "email" as const },
  { name: "serviceCategory", label: "Service category", placeholder: "e.g. Stationery, Fuel, Courier" },
  { name: "address", label: "Address", full: true },
  { name: "paymentInfo", label: "Payment information", full: true, placeholder: "Bank account / bKash / terms" },
  { name: "status", label: "Status", type: "select" as const, required: true, options: [{ value: "ACTIVE", label: "Active" }, { value: "INACTIVE", label: "Inactive" }] },
  { name: "notes", label: "Notes", type: "textarea" as const },
];

export function AddVendorButton({ defaultOpen }: { defaultOpen?: boolean }) {
  return (
    <FormButton defaultOpen={defaultOpen} title="Add vendor" icon={Handshake} endpoint="/api/vendors" successMessage="Vendor added" initial={{ status: "ACTIVE" }} fields={vendorFields}>
      <Handshake /> Add vendor
    </FormButton>
  );
}

export interface VendorRow { id: string; name: string; companyName: string | null; contactPerson: string | null; phone: string | null; email: string | null; address: string | null; serviceCategory: string | null; paymentInfo: string | null; notes: string | null; status: string; total: number; count: number; last: string | null }

const clean = (r: VendorRow) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, v ?? ""]));

export function VendorsTable({ rows, canManage }: { rows: VendorRow[]; canManage: boolean }) {
  return (
    <DataTable
      rows={rows}
      pageSize={15}
      searchText={(r) => `${r.name} ${r.companyName ?? ""} ${r.serviceCategory ?? ""} ${r.contactPerson ?? ""} ${r.phone ?? ""}`}
      filters={[
        { key: "status", label: "Status", options: [{ value: "ACTIVE", label: "Active" }, { value: "INACTIVE", label: "Inactive" }], match: (r, v) => r.status === v },
        { key: "svc", label: "Service", options: [...new Set(rows.map((r) => r.serviceCategory).filter(Boolean))].map((s) => ({ value: s!, label: s! })), match: (r, v) => r.serviceCategory === v },
      ]}
      empty={{ title: "No vendors yet", message: "Add suppliers and service providers to link them with purchases and expenses." }}
      columns={[
        { key: "name", label: "Vendor", render: (r) => <Link href={`/vendors/${r.id}`} className="block hover:underline"><span className="block font-medium text-neutral-900">{r.name}</span><span className="text-xs text-neutral-500">{r.serviceCategory ?? "—"}</span></Link> },
        { key: "contactPerson", label: "Contact", hideOnMobile: true, render: (r) => <span>{r.contactPerson ?? "—"}<span className="block text-xs text-neutral-500">{r.phone}</span></span> },
        { key: "email", label: "Email", hideOnMobile: true, render: (r) => r.email ?? "—" },
        { key: "count", label: "Transactions", align: "right" },
        { key: "total", label: "Total paid", align: "right", render: (r) => <span className="font-semibold">{bdt(r.total, { decimals: false })}</span> },
        { key: "last", label: "Last", hideOnMobile: true, render: (r) => fmtDate(r.last) },
        { key: "status", label: "Status", render: (r) => <ActiveBadge active={r.status === "ACTIVE"} /> },
        { key: "actions", label: "", render: (r) => (canManage ? <RowActions edit={{ title: `Edit ${r.name}`, icon: Handshake, endpoint: `/api/vendors/${r.id}`, fields: vendorFields, initial: clean(r) }} del={{ endpoint: `/api/vendors/${r.id}`, label: r.name, message: "Vendors linked to expenses or requests cannot be deleted; set them Inactive instead." }} /> : null) },
      ]}
    />
  );
}

export function EditVendorButton({ row }: { row: VendorRow }) {
  return <RowActions edit={{ title: `Edit ${row.name}`, icon: Handshake, endpoint: `/api/vendors/${row.id}`, fields: vendorFields, initial: clean(row) }} />;
}
