"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { X } from "lucide-react";
import { Icon } from "@/components/ui/icon";
import { cn } from "@/lib/cn";
import { GROUP_LABEL } from "./nav";

export interface SideItem {
  href: string;
  label: string;
  icon: string;
  group: keyof typeof GROUP_LABEL;
  badge?: number;
}

export function Sidebar({ items, open, onClose, company }: { items: SideItem[]; open: boolean; onClose: () => void; company: string }) {
  const path = usePathname();
  const isActive = (href: string) =>
    href === "/" ? path === "/" : href === "/requests" ? path === "/requests" || (path.startsWith("/requests/") && !path.startsWith("/requests/new")) : path.startsWith(href);
  const groups = Object.keys(GROUP_LABEL) as (keyof typeof GROUP_LABEL)[];
  return (
    <>
      <div className={cn("fixed inset-0 z-40 bg-black/40 lg:hidden", open ? "block" : "hidden")} onClick={onClose} />
      <aside
        className={cn(
          "no-print fixed inset-y-0 left-0 z-50 flex w-[264px] flex-col bg-neutral-950 text-neutral-300 transition-transform duration-200 lg:translate-x-0",
          open ? "translate-x-0" : "-translate-x-full",
        )}
      >
        <div className="flex h-16 items-center gap-3 px-5">
          <div className="grid size-9 place-items-center rounded-xl bg-white text-[13px] font-black tracking-tighter text-neutral-950">P2P</div>
          <div className="min-w-0 flex-1">
            <p className="text-[15px] font-semibold leading-tight text-white">P2P Admin</p>
            <p className="truncate text-[11px] text-neutral-500">{company}</p>
          </div>
          <button className="rounded-lg p-1 text-neutral-400 hover:bg-white/10 lg:hidden" onClick={onClose} aria-label="Close menu">
            <X className="size-5" />
          </button>
        </div>
        <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
          {groups.map((g) => {
            const list = items.filter((i) => i.group === g);
            if (!list.length) return null;
            return (
              <div key={g}>
                <p className="mb-1.5 px-3 text-[10px] font-semibold uppercase tracking-[0.14em] text-neutral-600">{GROUP_LABEL[g]}</p>
                <ul className="space-y-0.5">
                  {list.map((i) => {
                    const active = isActive(i.href);
                    return (
                      <li key={i.href}>
                        <Link
                          href={i.href}
                          onClick={onClose}
                          className={cn(
                            "group flex items-center gap-3 rounded-xl px-3 py-2 text-[13.5px] font-medium transition-colors",
                            active ? "bg-white text-neutral-950" : "text-neutral-400 hover:bg-white/[0.06] hover:text-white",
                          )}
                        >
                          <Icon name={i.icon} className={cn("size-[18px] shrink-0", active ? "text-neutral-950" : "text-neutral-500 group-hover:text-white")} />
                          <span className="flex-1 truncate">{i.label}</span>
                          {!!i.badge && (
                            <span className={cn("min-w-5 rounded-full px-1.5 text-center text-[10px] font-bold leading-5", active ? "bg-neutral-950 text-white" : "bg-white text-neutral-950")}>
                              {i.badge > 99 ? "99+" : i.badge}
                            </span>
                          )}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}
        </nav>
        <div className="border-t border-white/5 px-5 py-4 text-[11px] text-neutral-600">P2P Administration · v1.0</div>
      </aside>
    </>
  );
}
