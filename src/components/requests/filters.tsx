"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Search, X } from "lucide-react";
import { Input, Select } from "@/components/ui/field";
import { Button } from "@/components/ui/button";
import { STATUS_LABEL, STATUS_ORDER } from "@/lib/status";

export function RequestFilters({ concerns, categories, showConcern }: { concerns: { id: string; name: string }[]; categories: { id: string; name: string; code: string }[]; showConcern: boolean }) {
  const router = useRouter();
  const sp = useSearchParams();
  const [q, setQ] = useState(sp.get("q") ?? "");
  useEffect(() => setQ(sp.get("q") ?? ""), [sp]);

  function set(k: string, v: string) {
    const p = new URLSearchParams(sp.toString());
    if (v) p.set(k, v);
    else p.delete(k);
    p.delete("page");
    router.push(`/requests?${p.toString()}`);
  }
  const active = ["q", "status", "concern", "category", "priority", "from", "to", "mine"].some((k) => sp.get(k));

  return (
    <div className="no-print flex flex-wrap gap-2 border-b border-neutral-100 p-4 [&>*]:min-w-[140px] [&>*]:flex-1">
      <form
        className="relative min-w-[220px]! flex-[2]!"
        onSubmit={(e) => {
          e.preventDefault();
          set("q", q.trim());
        }}
      >
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-neutral-400" />
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tracking ID, title, description…" className="h-9 pl-9" aria-label="Search requests" />
      </form>
      <Select className="h-9" value={sp.get("status") ?? ""} onChange={(e) => set("status", e.target.value)} aria-label="Status">
        <option value="">All statuses</option>
        <option value="pending">Pending (all)</option>
        <option value="open">Open (not closed)</option>
        {STATUS_ORDER.map((s) => (
          <option key={s} value={s}>{STATUS_LABEL[s]}</option>
        ))}
      </Select>
      {showConcern && (
        <Select className="h-9" value={sp.get("concern") ?? ""} onChange={(e) => set("concern", e.target.value)} aria-label="Concern">
          <option value="">All concerns</option>
          {concerns.map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </Select>
      )}
      <Select className="h-9" value={sp.get("category") ?? ""} onChange={(e) => set("category", e.target.value)} aria-label="Category">
        <option value="">All categories</option>
        {categories.map((c) => (
          <option key={c.id} value={c.id}>{c.code}. {c.name}</option>
        ))}
      </Select>
      <Select className="h-9" value={sp.get("priority") ?? ""} onChange={(e) => set("priority", e.target.value)} aria-label="Priority">
        <option value="">Any priority</option>
        <option value="URGENT">Urgent</option>
        <option value="HIGH">High</option>
        <option value="NORMAL">Normal</option>
        <option value="LOW">Low</option>
      </Select>
      <Input type="date" className="h-9" value={sp.get("from") ?? ""} onChange={(e) => set("from", e.target.value)} aria-label="From date" title="Submitted from" />
      <div className="flex gap-2">
        <Input type="date" className="h-9" value={sp.get("to") ?? ""} onChange={(e) => set("to", e.target.value)} aria-label="To date" title="Submitted to" />
        {active && (
          <Button variant="ghost" size="icon" className="h-9 shrink-0" onClick={() => router.push("/requests")} title="Clear filters" aria-label="Clear filters">
            <X />
          </Button>
        )}
      </div>
    </div>
  );
}

export function SortSelect() {
  const router = useRouter();
  const sp = useSearchParams();
  return (
    <Select
      className="h-9 w-44"
      value={sp.get("sort") ?? "newest"}
      onChange={(e) => {
        const p = new URLSearchParams(sp.toString());
        p.set("sort", e.target.value);
        router.push(`/requests?${p.toString()}`);
      }}
      aria-label="Sort"
    >
      <option value="newest">Newest first</option>
      <option value="oldest">Oldest first</option>
      <option value="budget">Highest budget</option>
      <option value="required">Required date</option>
      <option value="priority">Priority</option>
      <option value="updated">Recently updated</option>
    </Select>
  );
}
