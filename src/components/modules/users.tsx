"use client";
import { Building2, FolderTree, UserPlus, UserCog } from "lucide-react";
import { FormButton } from "@/components/ui/form-button";
import { DataTable } from "@/components/ui/data-table";
import { ActiveBadge, Badge } from "@/components/ui/badge";
import { RowActions } from "./row-actions";
import { opts, type Opt } from "./common";
import { bdt, timeAgo } from "@/lib/format";
import { initials } from "@/lib/format";

export interface UserRow { id: string; name: string; email: string; role: string; phone: string | null; designation: string | null; isActive: boolean; permissions: string[]; approvalLimit: number | null; concernId: string | null; concern: string | null; departmentId: string | null; department: string | null; lastLoginAt: string | null; isSelf: boolean }

const ROLES = [
  { value: "ADMIN", label: "Admin — full access" },
  { value: "MANAGER", label: "Manager — management access" },
  { value: "EXECUTIVE", label: "Executive — limited access" },
];

function userFields(concerns: Opt[], depts: Opt[], perms: { value: string; label: string }[], isNew: boolean) {
  return [
    { name: "name", label: "Full name", required: true },
    { name: "email", label: "Email (login)", type: "email" as const, required: true },
    { name: "password", label: isNew ? "Password" : "New password", type: "password" as const, required: isNew, hint: isNew ? "At least 8 characters with a letter and a number" : "Leave blank to keep the current password" },
    { name: "role", label: "Role", type: "select" as const, required: true, options: ROLES },
    { name: "concernId", label: "Concern", type: "select" as const, options: opts(concerns), placeholder: "All / head office" },
    { name: "departmentId", label: "Department", type: "select" as const, options: opts(depts) },
    { name: "designation", label: "Designation" },
    { name: "phone", label: "Phone" },
    { name: "approvalLimit", label: "Approval limit (৳)", type: "number" as const, hint: "Max amount this manager can approve. Blank = no limit.", showIf: (v: Record<string, unknown>) => v.role === "MANAGER" },
    { name: "permissions", label: "Extra permissions for this Executive", type: "checkgroup" as const, options: perms, hint: "Executives can always submit requests, see their own requests and upload documents.", showIf: (v: Record<string, unknown>) => v.role === "EXECUTIVE" },
    { name: "isActive", label: "Account active", type: "checkbox" as const },
  ];
}

export function AddUserButton({ concerns, depts, perms }: { concerns: Opt[]; depts: Opt[]; perms: { value: string; label: string }[] }) {
  return (
    <FormButton title="Add user" icon={UserPlus} endpoint="/api/users" successMessage="User created" initial={{ role: "EXECUTIVE", isActive: true, permissions: [] }} fields={userFields(concerns, depts, perms, true)}>
      <UserPlus /> Add user
    </FormButton>
  );
}

export function UsersTable({ rows, concerns, depts, perms, initialQuery }: { rows: UserRow[]; concerns: Opt[]; depts: Opt[]; perms: { value: string; label: string }[]; initialQuery?: string }) {
  return (
    <DataTable
      rows={rows}
      initialQuery={initialQuery}
      pageSize={15}
      searchText={(r) => `${r.name} ${r.email} ${r.concern ?? ""} ${r.designation ?? ""}`}
      filters={[
        { key: "role", label: "Role", options: ROLES.map((r) => ({ value: r.value, label: r.value.charAt(0) + r.value.slice(1).toLowerCase() })), match: (r, v) => r.role === v },
        { key: "concern", label: "Concern", options: concerns.map((c) => ({ value: c.id, label: c.name })), match: (r, v) => r.concernId === v },
        { key: "active", label: "Status", options: [{ value: "1", label: "Active" }, { value: "0", label: "Inactive" }], match: (r, v) => r.isActive === (v === "1") },
      ]}
      columns={[
        {
          key: "name",
          label: "User",
          render: (r) => (
            <span className="flex items-center gap-3">
              <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-neutral-950 text-xs font-semibold text-white">{initials(r.name)}</span>
              <span className="min-w-0">
                <span className="block font-medium text-neutral-900">{r.name}{r.isSelf && <span className="ml-1 text-xs text-neutral-400">(you)</span>}</span>
                <span className="block text-xs text-neutral-500">{r.email}</span>
              </span>
            </span>
          ),
        },
        { key: "role", label: "Role", render: (r) => <Badge className={r.role === "ADMIN" ? "bg-neutral-950 text-white ring-neutral-950" : r.role === "MANAGER" ? "bg-neutral-200 text-neutral-900 ring-neutral-300" : undefined}>{r.role.charAt(0) + r.role.slice(1).toLowerCase()}</Badge> },
        { key: "concern", label: "Concern", render: (r) => r.concern ?? <span className="text-neutral-400">All</span> },
        { key: "department", label: "Department", hideOnMobile: true, render: (r) => r.department ?? "—" },
        { key: "access", label: "Access", hideOnMobile: true, render: (r) => (r.role === "MANAGER" ? (r.approvalLimit !== null ? `Approves up to ${bdt(r.approvalLimit, { decimals: false })}` : "No approval limit") : r.role === "EXECUTIVE" ? `${r.permissions.length} extra permission${r.permissions.length === 1 ? "" : "s"}` : "Full access") },
        { key: "lastLoginAt", label: "Last login", hideOnMobile: true, render: (r) => (r.lastLoginAt ? timeAgo(r.lastLoginAt) : "Never") },
        { key: "isActive", label: "Status", render: (r) => <ActiveBadge active={r.isActive} /> },
        {
          key: "actions",
          label: "",
          render: (r) => (
            <RowActions
              edit={{
                title: `Edit ${r.name}`,
                icon: UserCog,
                endpoint: `/api/users/${r.id}`,
                fields: userFields(concerns, depts, perms, false),
                initial: { ...r, password: "", concernId: r.concernId ?? "", departmentId: r.departmentId ?? "", phone: r.phone ?? "", designation: r.designation ?? "", approvalLimit: r.approvalLimit ?? "" },
                transform: (v) => ({ ...v, approvalLimit: v.approvalLimit === "" ? null : v.approvalLimit }),
              }}
            />
          ),
        },
      ]}
    />
  );
}

export interface ConcernRow { id: string; name: string; code: string; description: string | null; address: string | null; isActive: boolean; users: number; requests: number; spend: number }
const concernFields = [
  { name: "name", label: "Concern name", required: true },
  { name: "code", label: "Short code", required: true, hint: "Up to 10 letters, e.g. TEX" },
  { name: "address", label: "Address", full: true },
  { name: "description", label: "Description", type: "textarea" as const },
  { name: "isActive", label: "Active (can submit requests)", type: "checkbox" as const },
];

export function AddConcernButton() {
  return (
    <FormButton variant="secondary" title="Add concern" icon={Building2} endpoint="/api/concerns" successMessage="Concern added" initial={{ isActive: true }} fields={concernFields}>
      <Building2 /> Add concern
    </FormButton>
  );
}

export function ConcernsTable({ rows }: { rows: ConcernRow[] }) {
  return (
    <DataTable
      rows={rows}
      searchText={(r) => `${r.name} ${r.code}`}
      columns={[
        { key: "name", label: "Concern", render: (r) => <span className="flex items-center gap-3"><span className="grid size-9 place-items-center rounded-xl bg-neutral-100 text-[10px] font-bold">{r.code}</span><span><span className="block font-medium text-neutral-900">{r.name}</span><span className="text-xs text-neutral-500">{r.address ?? ""}</span></span></span> },
        { key: "users", label: "Users", align: "right" },
        { key: "requests", label: "Requests", align: "right", render: (r) => <a className="hover:underline" href={`/requests?concern=${r.id}`}>{r.requests}</a> },
        { key: "spend", label: "Total spend", align: "right", render: (r) => bdt(r.spend, { decimals: false }) },
        { key: "isActive", label: "Status", render: (r) => <ActiveBadge active={r.isActive} /> },
        { key: "dash", label: "", render: (r) => <a href={`/?concern=${r.id}`} className="text-xs font-medium text-neutral-500 hover:text-neutral-900">Dashboard →</a> },
        { key: "actions", label: "", render: (r) => <RowActions edit={{ title: `Edit ${r.name}`, icon: Building2, endpoint: `/api/concerns/${r.id}`, fields: concernFields, initial: { ...r, address: r.address ?? "", description: r.description ?? "" } }} del={r.requests === 0 && r.users === 0 ? { endpoint: `/api/concerns/${r.id}`, label: r.name } : undefined} /> },
      ]}
    />
  );
}

export interface DeptRow { id: string; name: string; isActive: boolean; users: number }
const deptFields = [
  { name: "name", label: "Department name", required: true, full: true },
  { name: "isActive", label: "Active", type: "checkbox" as const },
];
export function AddDeptButton() {
  return (
    <FormButton variant="secondary" size="sm" title="Add department" icon={FolderTree} endpoint="/api/departments" successMessage="Department added" initial={{ isActive: true }} fields={deptFields}>
      <FolderTree /> Add department
    </FormButton>
  );
}
export function DeptTable({ rows }: { rows: DeptRow[] }) {
  return (
    <DataTable
      rows={rows}
      columns={[
        { key: "name", label: "Department", render: (r) => <span className="font-medium text-neutral-900">{r.name}</span> },
        { key: "users", label: "Users", align: "right" },
        { key: "isActive", label: "Status", render: (r) => <ActiveBadge active={r.isActive} /> },
        { key: "actions", label: "", render: (r) => <RowActions edit={{ title: "Edit department", icon: FolderTree, endpoint: `/api/departments/${r.id}`, fields: deptFields, initial: { ...r } }} del={r.users === 0 ? { endpoint: `/api/departments/${r.id}`, label: r.name } : undefined} /> },
      ]}
    />
  );
}
