"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bell, ChevronDown, KeyRound, LogOut, Menu, Search, UserRound } from "lucide-react";
import { api, cn } from "@/lib/client";
import { initials, timeAgo } from "@/lib/format";

interface Hit { type: string; title: string; subtitle: string; href: string }
interface Notif { id: string; title: string; message: string; link: string | null; isRead: boolean; createdAt: string }

function useOutside(ref: React.RefObject<HTMLElement | null>, cb: () => void) {
  useEffect(() => {
    const h = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && cb();
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, [ref, cb]);
}

export function Topbar({ user, unread, onMenu }: { user: { name: string; email: string; role: string; concern?: string | null }; unread: number; onMenu: () => void }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<Hit[] | null>(null);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifs, setNotifs] = useState<Notif[] | null>(null);
  const [count, setCount] = useState(unread);
  const [menuOpen, setMenuOpen] = useState(false);
  const searchRef = useRef<HTMLDivElement>(null);
  const notifRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  useOutside(searchRef, () => setHits(null));
  useOutside(notifRef, () => setNotifOpen(false));
  useOutside(menuRef, () => setMenuOpen(false));

  useEffect(() => setCount(unread), [unread]);

  useEffect(() => {
    if (q.trim().length < 2) {
      setHits(null);
      return;
    }
    const t = setTimeout(() => {
      api<Hit[]>(`/api/search?q=${encodeURIComponent(q.trim())}`).then(setHits).catch(() => setHits([]));
    }, 250);
    return () => clearTimeout(t);
  }, [q]);

  async function openNotifs() {
    setNotifOpen((o) => !o);
    const d = await api<{ items: Notif[]; unread: number }>("/api/notifications").catch(() => null);
    if (d) {
      setNotifs(d.items);
      setCount(d.unread);
    }
  }

  async function markAll() {
    await api("/api/notifications", { body: { all: true } });
    setCount(0);
    setNotifs((n) => n?.map((x) => ({ ...x, isRead: true })) ?? null);
    router.refresh();
  }

  async function logout() {
    await api("/api/auth/logout", { method: "POST" }).catch(() => {});
    window.location.href = "/login";
  }

  return (
    <header className="no-print sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-neutral-200/80 bg-white/85 px-4 backdrop-blur-md sm:px-6">
      <button className="rounded-lg p-2 text-neutral-600 hover:bg-neutral-100 lg:hidden" onClick={onMenu} aria-label="Open menu">
        <Menu className="size-5" />
      </button>

      <div ref={searchRef} className="relative max-w-md flex-1">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (q.trim()) {
              setHits(null);
              router.push(`/search?q=${encodeURIComponent(q.trim())}`);
            }
          }}
        >
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-neutral-400" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search requests, tracking ID, vendors, vehicles…"
            className="h-10 w-full rounded-xl border border-transparent bg-neutral-100 pl-9 pr-3 text-sm placeholder:text-neutral-400 focus:border-neutral-300 focus:bg-white focus:outline-none"
            aria-label="Global search"
          />
        </form>
        {hits && (
          <div className="animate-in absolute left-0 right-0 top-12 overflow-hidden rounded-xl border border-neutral-200 bg-white shadow-pop">
            {hits.length === 0 ? (
              <p className="px-4 py-6 text-center text-sm text-neutral-500">No results for “{q}”</p>
            ) : (
              <ul className="max-h-96 overflow-y-auto py-1">
                {hits.map((h, i) => (
                  <li key={i}>
                    <Link href={h.href} onClick={() => { setHits(null); setQ(""); }} className="flex items-center gap-3 px-4 py-2.5 hover:bg-neutral-50">
                      <span className="w-20 shrink-0 text-[10px] font-semibold uppercase tracking-wide text-neutral-400">{h.type}</span>
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium text-neutral-900">{h.title}</span>
                        <span className="block truncate text-xs text-neutral-500">{h.subtitle}</span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>

      <div className="ml-auto flex items-center gap-1.5">
        <div ref={notifRef} className="relative">
          <button onClick={openNotifs} className="relative grid size-10 place-items-center rounded-xl text-neutral-600 hover:bg-neutral-100" aria-label={`Notifications (${count} unread)`}>
            <Bell className="size-5" />
            {count > 0 && (
              <span className="absolute right-1 top-1 grid min-w-[18px] place-items-center rounded-full bg-neutral-950 px-1 text-[10px] font-bold leading-[18px] text-white ring-2 ring-white">
                {count > 99 ? "99+" : count}
              </span>
            )}
          </button>
          {notifOpen && (
            <div className="animate-in absolute right-0 top-12 w-[min(92vw,380px)] overflow-hidden rounded-2xl border border-neutral-200 bg-white shadow-pop">
              <div className="flex items-center justify-between border-b border-neutral-100 px-4 py-3">
                <p className="text-sm font-semibold">Notifications</p>
                {count > 0 && (
                  <button onClick={markAll} className="text-xs font-medium text-neutral-500 hover:text-neutral-900">
                    Mark all as read
                  </button>
                )}
              </div>
              <ul className="max-h-[420px] divide-y divide-neutral-100 overflow-y-auto">
                {notifs === null ? (
                  <li className="px-4 py-8 text-center text-sm text-neutral-400">Loading…</li>
                ) : notifs.length === 0 ? (
                  <li className="px-4 py-8 text-center text-sm text-neutral-500">You’re all caught up.</li>
                ) : (
                  notifs.map((n) => (
                    <li key={n.id}>
                      <Link
                        href={n.link ?? "/notifications"}
                        onClick={() => {
                          setNotifOpen(false);
                          if (!n.isRead) api("/api/notifications", { body: { ids: [n.id] } }).then(() => setCount((c) => Math.max(0, c - 1)));
                        }}
                        className={cn("flex gap-3 px-4 py-3 hover:bg-neutral-50", !n.isRead && "bg-neutral-50/70")}
                      >
                        <span className={cn("mt-1.5 size-2 shrink-0 rounded-full", n.isRead ? "bg-transparent" : "bg-neutral-950")} />
                        <span className="min-w-0">
                          <span className="block text-sm font-medium text-neutral-900">{n.title}</span>
                          <span className="line-clamp-2 block text-xs text-neutral-500">{n.message}</span>
                          <span className="mt-1 block text-[11px] text-neutral-400">{timeAgo(n.createdAt)}</span>
                        </span>
                      </Link>
                    </li>
                  ))
                )}
              </ul>
              <Link href="/notifications" onClick={() => setNotifOpen(false)} className="block border-t border-neutral-100 py-2.5 text-center text-xs font-medium text-neutral-600 hover:bg-neutral-50">
                View all notifications
              </Link>
            </div>
          )}
        </div>

        <div ref={menuRef} className="relative">
          <button onClick={() => setMenuOpen((o) => !o)} className="flex items-center gap-2.5 rounded-xl py-1.5 pl-1.5 pr-2 hover:bg-neutral-100" aria-label="Account menu">
            <span className="grid size-8 place-items-center rounded-lg bg-neutral-950 text-xs font-semibold text-white">{initials(user.name)}</span>
            <span className="hidden text-left sm:block">
              <span className="block max-w-[140px] truncate text-sm font-medium leading-tight text-neutral-900">{user.name}</span>
              <span className="block text-[11px] leading-tight text-neutral-500">{user.role}</span>
            </span>
            <ChevronDown className="hidden size-4 text-neutral-400 sm:block" />
          </button>
          {menuOpen && (
            <div className="animate-in absolute right-0 top-12 w-60 overflow-hidden rounded-2xl border border-neutral-200 bg-white py-1 shadow-pop">
              <div className="border-b border-neutral-100 px-4 py-3">
                <p className="truncate text-sm font-semibold">{user.name}</p>
                <p className="truncate text-xs text-neutral-500">{user.email}</p>
                {user.concern && <p className="mt-1 truncate text-xs text-neutral-500">{user.concern}</p>}
              </div>
              <Link href="/profile" onClick={() => setMenuOpen(false)} className="flex items-center gap-2.5 px-4 py-2.5 text-sm text-neutral-700 hover:bg-neutral-50">
                <UserRound className="size-4" /> My profile
              </Link>
              <Link href="/profile#password" onClick={() => setMenuOpen(false)} className="flex items-center gap-2.5 px-4 py-2.5 text-sm text-neutral-700 hover:bg-neutral-50">
                <KeyRound className="size-4" /> Change password
              </Link>
              <button onClick={logout} className="flex w-full items-center gap-2.5 border-t border-neutral-100 px-4 py-2.5 text-sm text-red-600 hover:bg-red-50">
                <LogOut className="size-4" /> Sign out
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
