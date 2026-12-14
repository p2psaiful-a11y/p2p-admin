/**
 * Minimal translation layer. English is the default.
 * To add Bangla, add a `bn` dictionary with the same keys and set DEFAULT_LOCALE or a user preference.
 */
export const DEFAULT_LOCALE = "en" as const;

const en = {
  "nav.dashboard": "Dashboard",
  "nav.requests": "All Requests",
  "nav.newRequest": "New Request",
  "nav.categories": "Admin Categories",
  "nav.inventory": "Purchase & Inventory",
  "nav.transport": "Transport & Vehicles",
  "nav.expenses": "Expenses & Petty Cash",
  "nav.vendors": "Vendors",
  "nav.reports": "Reports",
  "nav.notifications": "Notifications",
  "nav.users": "Users & Concerns",
  "nav.activity": "Activity Log",
  "nav.settings": "Settings",
  "app.name": "P2P Admin",
  "app.fullName": "P2P Administration",
} as const;

export type TKey = keyof typeof en;
const dictionaries: Record<string, Partial<Record<TKey, string>>> = { en };

export function t(key: TKey, locale: string = DEFAULT_LOCALE) {
  return dictionaries[locale]?.[key] ?? en[key];
}
