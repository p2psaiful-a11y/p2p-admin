import { cn } from "@/lib/cn";

export function Card({ className, children, ...p }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn("rounded-2xl border border-neutral-200/80 bg-white shadow-card", className)} {...p}>
      {children}
    </div>
  );
}

export function CardHeader({
  title,
  icon: Icon,
  description,
  action,
  className,
}: {
  title: string;
  icon?: React.ComponentType<{ className?: string }>;
  description?: string;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex items-start justify-between gap-3 border-b border-neutral-100 px-5 py-4", className)}>
      <div className="flex min-w-0 items-center gap-2.5">
        {Icon && (
          <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-neutral-100 text-neutral-700">
            <Icon className="size-4" />
          </span>
        )}
        <div className="min-w-0">
          <h3 className="truncate text-sm font-semibold text-neutral-900">{title}</h3>
          {description && <p className="truncate text-xs text-neutral-500">{description}</p>}
        </div>
      </div>
      {action}
    </div>
  );
}
