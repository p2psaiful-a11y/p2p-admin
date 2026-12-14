import type { Priority, RequestStatus } from "@prisma/client";
import { PRIORITY_LABEL, PRIORITY_STYLE, STATUS_LABEL, STATUS_STYLE } from "@/lib/status";
import { cn } from "@/lib/cn";

export function Badge({ className, children }: { className?: string; children: React.ReactNode }) {
  return (
    <span className={cn("inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-medium ring-1 ring-inset", className ?? "bg-neutral-100 text-neutral-700 ring-neutral-200")}>
      {children}
    </span>
  );
}

export function StatusBadge({ status }: { status: RequestStatus }) {
  return <Badge className={STATUS_STYLE[status]}>{STATUS_LABEL[status]}</Badge>;
}

export function PriorityBadge({ priority }: { priority: Priority }) {
  return <Badge className={PRIORITY_STYLE[priority]}>{PRIORITY_LABEL[priority]}</Badge>;
}

const PAY: Record<string, string> = {
  PAID: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  UNPAID: "bg-red-50 text-red-700 ring-red-200",
  PARTIAL: "bg-amber-50 text-amber-800 ring-amber-200",
};
export function PayBadge({ status }: { status: string }) {
  return <Badge className={PAY[status]}>{status.charAt(0) + status.slice(1).toLowerCase()}</Badge>;
}

export function ActiveBadge({ active, on = "Active", off = "Inactive" }: { active: boolean; on?: string; off?: string }) {
  return <Badge className={active ? "bg-neutral-900 text-white ring-neutral-900" : "bg-neutral-100 text-neutral-500 ring-neutral-200"}>{active ? on : off}</Badge>;
}
