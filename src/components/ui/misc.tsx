import Link from "next/link";
import { ChevronLeft, ChevronRight, Inbox } from "lucide-react";
import { cn } from "@/lib/cn";

export function PageHeader({
  title,
  description,
  icon: Icon,
  actions,
  back,
}: {
  title: string;
  description?: string;
  icon: React.ComponentType<{ className?: string }>;
  actions?: React.ReactNode;
  back?: { href: string; label: string };
}) {
  return (
    <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        {back && (
          <Link href={back.href} className="no-print mb-2 inline-flex items-center gap-1 text-xs font-medium text-neutral-500 hover:text-neutral-900">
            <ChevronLeft className="size-3.5" /> {back.label}
          </Link>
        )}
        <div className="flex items-center gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-neutral-950 text-white shadow-sm">
            <Icon className="size-5" />
          </span>
          <div className="min-w-0">
            <h1 className="truncate text-xl font-semibold tracking-tight text-neutral-950 sm:text-2xl">{title}</h1>
            {description && <p className="mt-0.5 text-sm text-neutral-500">{description}</p>}
          </div>
        </div>
      </div>
      {actions && <div className="no-print flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function EmptyState({
  title,
  message,
  icon: Icon = Inbox,
  action,
  className,
}: {
  title: string;
  message?: string;
  icon?: React.ComponentType<{ className?: string }>;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col items-center justify-center px-6 py-14 text-center", className)}>
      <span className="mb-3 grid size-12 place-items-center rounded-2xl bg-neutral-100 text-neutral-400">
        <Icon className="size-6" />
      </span>
      <p className="text-sm font-semibold text-neutral-900">{title}</p>
      {message && <p className="mt-1 max-w-sm text-sm text-neutral-500">{message}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function StatCard({
  label,
  value,
  icon: Icon,
  hint,
  href,
  dark,
}: {
  label: string;
  value: string | number;
  icon: React.ComponentType<{ className?: string }>;
  hint?: string;
  href?: string;
  dark?: boolean;
}) {
  const body = (
    <div
      className={cn(
        "group h-full rounded-2xl border p-4 shadow-card transition-all duration-150 sm:p-5",
        dark ? "border-neutral-900 bg-neutral-950 text-white" : "border-neutral-200/80 bg-white",
        href && "hover:-translate-y-0.5 hover:shadow-md",
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <p className={cn("text-xs font-medium", dark ? "text-neutral-400" : "text-neutral-500")}>{label}</p>
        <span className={cn("grid size-8 place-items-center rounded-lg", dark ? "bg-white/10 text-white" : "bg-neutral-100 text-neutral-700")}>
          <Icon className="size-4" />
        </span>
      </div>
      <p className="mt-2 text-2xl font-semibold tracking-tight tabular-nums sm:text-[26px]">{value}</p>
      {hint && <p className={cn("mt-1 text-xs", dark ? "text-neutral-400" : "text-neutral-500")}>{hint}</p>}
    </div>
  );
  return href ? (
    <Link href={href} className="block h-full">
      {body}
    </Link>
  ) : (
    body
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("animate-pulse rounded-lg bg-neutral-200/70", className)} />;
}

export function Pagination({ page, pages, total, makeHref }: { page: number; pages: number; total: number; makeHref: (p: number) => string }) {
  if (total === 0) return null;
  return (
    <div className="no-print flex items-center justify-between gap-3 border-t border-neutral-100 px-5 py-3 text-xs text-neutral-500">
      <span>
        Page <b className="text-neutral-900">{page}</b> of {pages} · {total} record{total === 1 ? "" : "s"}
      </span>
      <div className="flex gap-1">
        <PagerLink href={page > 1 ? makeHref(page - 1) : undefined} label="Previous">
          <ChevronLeft className="size-4" />
        </PagerLink>
        <PagerLink href={page < pages ? makeHref(page + 1) : undefined} label="Next">
          <ChevronRight className="size-4" />
        </PagerLink>
      </div>
    </div>
  );
}

function PagerLink({ href, label, children }: { href?: string; label: string; children: React.ReactNode }) {
  const cls = "grid size-8 place-items-center rounded-lg ring-1 ring-inset ring-neutral-200";
  return href ? (
    <Link href={href} className={cn(cls, "bg-white text-neutral-700 hover:bg-neutral-50")} aria-label={label}>
      {children}
    </Link>
  ) : (
    <span className={cn(cls, "text-neutral-300")} aria-label={label}>
      {children}
    </span>
  );
}

export function Tabs({ tabs, active }: { tabs: { key: string; label: string; href: string; icon?: React.ComponentType<{ className?: string }>; count?: number }[]; active: string }) {
  return (
    <div className="no-print mb-5 flex gap-1 overflow-x-auto rounded-xl bg-neutral-200/60 p-1">
      {tabs.map((t) => (
        <Link
          key={t.key}
          href={t.href}
          className={cn(
            "flex shrink-0 items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium transition",
            active === t.key ? "bg-white text-neutral-950 shadow-sm" : "text-neutral-600 hover:text-neutral-900",
          )}
        >
          {t.icon && <t.icon className="size-4" />}
          {t.label}
          {t.count !== undefined && <span className="rounded-full bg-neutral-100 px-1.5 text-[11px] text-neutral-600">{t.count}</span>}
        </Link>
      ))}
    </div>
  );
}

export function KV({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-neutral-500">{label}</dt>
      <dd className="mt-0.5 break-words text-sm font-medium text-neutral-900">{children ?? "—"}</dd>
    </div>
  );
}
