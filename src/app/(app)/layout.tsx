import { requirePage } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { AppShell } from "@/components/shell/app-shell";
import { NAV } from "@/components/shell/nav";
import { t } from "@/lib/i18n";
import { ROLE_LABEL } from "@/lib/permissions";
import { getSettings } from "@/lib/settings";
import { runAlerts } from "@/lib/services/alerts";
import { PENDING_STATUSES } from "@/lib/status";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requirePage();
  runAlerts().catch((e) => console.error("alerts", e));
  const [unread, settings, pending] = await Promise.all([
    prisma.notification.count({ where: { userId: user.id, isRead: false } }),
    getSettings(),
    user.perms.has("request.review") ? prisma.request.count({ where: { status: { in: PENDING_STATUSES } } }) : Promise.resolve(0),
  ]);
  const items = NAV.filter((n) => !n.any || n.any.some((p) => user.perms.has(p))).map((n) => ({
    href: n.href,
    label: t(n.key),
    icon: n.icon,
    group: n.group,
    badge: n.href === "/requests" ? pending : n.href === "/notifications" ? unread : undefined,
  }));
  return (
    <AppShell items={items} unread={unread} company={settings.companyName} user={{ name: user.name, email: user.email, role: ROLE_LABEL[user.role], concern: user.concern?.name }}>
      {children}
    </AppShell>
  );
}
