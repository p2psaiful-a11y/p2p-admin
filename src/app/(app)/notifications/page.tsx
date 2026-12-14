import Link from "next/link";
import { Bell, AlertTriangle, CheckCircle2, XCircle, HelpCircle, Package, Receipt, UserCheck, MessageSquare, Wallet } from "lucide-react";
import { requirePage } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { Card } from "@/components/ui/card";
import { PageHeader, EmptyState, Pagination, Tabs } from "@/components/ui/misc";
import { MarkAllRead, MarkRead } from "@/components/modules/notifications";
import { fmtDateTime, timeAgo } from "@/lib/format";
import { cn } from "@/lib/cn";

export const metadata = { title: "Notifications" };

const ICON: Record<string, typeof Bell> = {
  REQUEST_APPROVED: CheckCircle2, REQUEST_COMPLETED: CheckCircle2, REQUEST_REJECTED: XCircle, MORE_INFO: HelpCircle, REQUEST_OVERDUE: AlertTriangle,
  REQUEST_PENDING_LONG: AlertTriangle, LOW_STOCK: Package, BILL_DUE: Receipt, REQUEST_ASSIGNED: UserCheck, COMMENT: MessageSquare, PETTY_CASH_LOW: Wallet,
};

export default async function NotificationsPage({ searchParams }: { searchParams: Promise<{ page?: string; filter?: string }> }) {
  const sp = await searchParams;
  const user = await requirePage();
  const where = { userId: user.id, ...(sp.filter === "unread" ? { isRead: false } : {}) };
  const page = Math.max(1, Number(sp.page) || 1);
  const [items, total, unread] = await Promise.all([
    prisma.notification.findMany({ where, orderBy: { createdAt: "desc" }, skip: (page - 1) * 25, take: 25 }),
    prisma.notification.count({ where }),
    prisma.notification.count({ where: { userId: user.id, isRead: false } }),
  ]);
  return (
    <>
      <PageHeader icon={Bell} title="Notifications" description={`${unread} unread`} actions={unread > 0 ? <MarkAllRead /> : undefined} />
      <Tabs active={sp.filter === "unread" ? "unread" : "all"} tabs={[{ key: "all", label: "All", href: "/notifications" }, { key: "unread", label: "Unread", href: "/notifications?filter=unread", count: unread }]} />
      <Card>
        {items.length === 0 ? (
          <EmptyState icon={Bell} title="No notifications" message="You’ll be notified about request updates, approvals, overdue items, bills and low stock." />
        ) : (
          <ul className="divide-y divide-neutral-100">
            {items.map((n) => {
              const I = ICON[n.type] ?? Bell;
              return (
                <li key={n.id}>
                  <MarkRead id={n.id}>
                    <Link href={n.link ?? "#"} className={cn("flex gap-4 px-5 py-4 hover:bg-neutral-50", !n.isRead && "bg-neutral-50/80")}>
                      <span className={cn("grid size-10 shrink-0 place-items-center rounded-xl", n.isRead ? "bg-neutral-100 text-neutral-500" : "bg-neutral-950 text-white")}>
                        <I className="size-4" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-2">
                          <span className={cn("text-sm", n.isRead ? "font-medium text-neutral-700" : "font-semibold text-neutral-950")}>{n.title}</span>
                          {!n.isRead && <span className="size-2 rounded-full bg-neutral-950" />}
                        </span>
                        <span className="mt-0.5 block text-sm text-neutral-600">{n.message}</span>
                        <span className="mt-1 block text-xs text-neutral-400" title={fmtDateTime(n.createdAt)}>{timeAgo(n.createdAt)}</span>
                      </span>
                    </Link>
                  </MarkRead>
                </li>
              );
            })}
          </ul>
        )}
        <Pagination page={page} pages={Math.max(1, Math.ceil(total / 25))} total={total} makeHref={(p) => `/notifications?page=${p}${sp.filter ? `&filter=${sp.filter}` : ""}`} />
      </Card>
    </>
  );
}
