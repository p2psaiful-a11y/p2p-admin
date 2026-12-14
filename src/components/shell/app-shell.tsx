"use client";
import { useState } from "react";
import { Sidebar, type SideItem } from "./sidebar";
import { Topbar } from "./topbar";

export function AppShell({
  items,
  user,
  unread,
  company,
  children,
}: {
  items: SideItem[];
  user: { name: string; email: string; role: string; concern?: string | null };
  unread: number;
  company: string;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className="min-h-screen">
      <Sidebar items={items} open={open} onClose={() => setOpen(false)} company={company} />
      <div className="lg:pl-[264px]">
        <Topbar user={user} unread={unread} onMenu={() => setOpen(true)} />
        <main className="print-full mx-auto w-full max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">{children}</main>
      </div>
    </div>
  );
}
