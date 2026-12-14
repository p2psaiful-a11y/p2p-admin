import type { Permission } from "@/lib/permissions";
import type { TKey } from "@/lib/i18n";

export interface NavItem {
  href: string;
  key: TKey;
  icon: string;
  any?: Permission[]; // visible if user has any of these
  group: "main" | "operations" | "insights" | "admin";
}

export const NAV: NavItem[] = [
  { href: "/", key: "nav.dashboard", icon: "LayoutDashboard", group: "main" },
  { href: "/requests", key: "nav.requests", icon: "Inbox", group: "main" },
  { href: "/requests/new", key: "nav.newRequest", icon: "PlusCircle", any: ["request.create"], group: "main" },
  { href: "/categories", key: "nav.categories", icon: "LayoutGrid", group: "main" },
  { href: "/inventory", key: "nav.inventory", icon: "ShoppingCart", any: ["inventory.view"], group: "operations" },
  { href: "/transport", key: "nav.transport", icon: "Car", any: ["transport.view"], group: "operations" },
  { href: "/expenses", key: "nav.expenses", icon: "Wallet", any: ["expense.view", "pettycash.view", "records.view"], group: "operations" },
  { href: "/vendors", key: "nav.vendors", icon: "Handshake", any: ["vendor.view"], group: "operations" },
  { href: "/reports", key: "nav.reports", icon: "BarChart3", any: ["reports.view"], group: "insights" },
  { href: "/notifications", key: "nav.notifications", icon: "Bell", group: "insights" },
  { href: "/users", key: "nav.users", icon: "Users", any: ["users.manage", "concerns.manage"], group: "admin" },
  { href: "/activity", key: "nav.activity", icon: "Activity", any: ["audit.view"], group: "admin" },
  { href: "/settings", key: "nav.settings", icon: "Settings", any: ["settings.manage"], group: "admin" },
];

export const GROUP_LABEL = { main: "Workspace", operations: "Operations", insights: "Insights", admin: "Administration" } as const;
