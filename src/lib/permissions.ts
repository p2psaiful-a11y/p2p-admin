import type { Role } from "@prisma/client";

/** Every permission the backend checks. */
export const PERMISSIONS = {
  "request.create": "Submit new requests",
  "request.viewOwn": "View own requests",
  "request.viewConcern": "View requests of assigned concern",
  "request.viewAll": "View requests of all concerns",
  "request.review": "Approve / reject requests",
  "request.process": "Process requests (assign, vendor, costs)",
  "attachment.upload": "Upload supporting documents",
  "expense.view": "View expenses",
  "expense.manage": "Record and edit expenses",
  "pettycash.view": "View petty cash",
  "pettycash.manage": "Manage petty cash ledger",
  "vendor.view": "View vendors",
  "vendor.manage": "Manage vendors",
  "inventory.view": "View inventory and purchases",
  "inventory.manage": "Manage inventory and purchases",
  "transport.view": "View vehicles, fuel and maintenance",
  "transport.manage": "Manage vehicles, fuel and maintenance",
  "records.view": "View utilities and SIM records",
  "records.manage": "Manage utilities and SIM records",
  "reports.view": "View reports",
  "reports.export": "Export reports",
  "users.manage": "Manage users and permissions",
  "concerns.manage": "Manage concerns and departments",
  "settings.manage": "Manage system settings",
  "audit.view": "View activity log",
} as const;

export type Permission = keyof typeof PERMISSIONS;

const ALL = Object.keys(PERMISSIONS) as Permission[];

const MANAGER: Permission[] = ALL.filter(
  (p) => !["users.manage", "concerns.manage", "settings.manage"].includes(p),
);

const EXECUTIVE_BASE: Permission[] = ["request.create", "request.viewOwn", "attachment.upload"];

/** Permissions Admin may switch on for individual Executives. */
export const EXECUTIVE_CONFIGURABLE: Permission[] = [
  "request.viewConcern",
  "expense.view",
  "pettycash.view",
  "vendor.view",
  "inventory.view",
  "transport.view",
  "records.view",
  "reports.view",
  "reports.export",
];

export function effectivePermissions(role: Role, extra: string[] = []): Set<Permission> {
  if (role === "ADMIN") return new Set(ALL);
  if (role === "MANAGER") return new Set(MANAGER);
  const granted = extra.filter((p): p is Permission =>
    (EXECUTIVE_CONFIGURABLE as string[]).includes(p),
  );
  return new Set([...EXECUTIVE_BASE, ...granted]);
}

export function can(user: { role: Role; permissions: string[] } | null | undefined, perm: Permission) {
  if (!user) return false;
  return effectivePermissions(user.role, user.permissions).has(perm);
}

export const ROLE_LABEL: Record<Role, string> = {
  ADMIN: "Admin",
  MANAGER: "Manager",
  EXECUTIVE: "Executive",
};
