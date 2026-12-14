"use client";
import { useMemo, useState } from "react";
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, ChevronsUpDown, Search } from "lucide-react";
import { Input, Select } from "./field";
import { EmptyState } from "./misc";
import { cn } from "@/lib/cn";

export interface Column<T> {
  key: string;
  label: string;
  render?: (row: T) => React.ReactNode;
  sortValue?: (row: T) => string | number | null;
  align?: "left" | "right" | "center";
  className?: string;
  hideOnMobile?: boolean;
}

export interface Filter<T> {
  key: string;
  label: string;
  options: { value: string; label: string }[];
  match: (row: T, value: string) => boolean;
}

export function DataTable<T extends { id: string }>({
  rows,
  columns,
  searchText,
  filters = [],
  pageSize = 10,
  toolbar,
  empty,
  initialQuery = "",
  rowClassName,
}: {
  rows: T[];
  columns: Column<T>[];
  searchText?: (row: T) => string;
  filters?: Filter<T>[];
  pageSize?: number;
  toolbar?: React.ReactNode;
  empty?: { title: string; message?: string; action?: React.ReactNode };
  initialQuery?: string;
  rowClassName?: (row: T) => string | undefined;
}) {
  const [q, setQ] = useState(initialQuery);
  const [fv, setFv] = useState<Record<string, string>>({});
  const [sort, setSort] = useState<{ key: string; dir: 1 | -1 } | null>(null);
  const [page, setPage] = useState(1);

  const filtered = useMemo(() => {
    let out = rows;
    const term = q.trim().toLowerCase();
    if (term && searchText) out = out.filter((r) => searchText(r).toLowerCase().includes(term));
    for (const f of filters) if (fv[f.key]) out = out.filter((r) => f.match(r, fv[f.key]));
    if (sort) {
      const col = columns.find((c) => c.key === sort.key);
      const get = col?.sortValue ?? ((r: T) => (r as Record<string, unknown>)[sort.key] as string | number | null);
      out = [...out].sort((a, b) => {
        const x = get(a);
        const y = get(b);
        if (x === y) return 0;
        if (x === null || x === undefined) return 1;
        if (y === null || y === undefined) return -1;
        return (x > y ? 1 : -1) * sort.dir;
      });
    }
    return out;
  }, [rows, q, fv, sort, filters, columns, searchText]);

  const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const cur = Math.min(page, pages);
  const visible = filtered.slice((cur - 1) * pageSize, cur * pageSize);

  return (
    <div>
      {(searchText || filters.length > 0 || toolbar) && (
        <div className="no-print flex flex-col gap-2 border-b border-neutral-100 p-4 sm:flex-row sm:items-center">
          {searchText && (
            <div className="relative flex-1 sm:max-w-xs">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-neutral-400" />
              <Input value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} placeholder="Search…" className="h-9 pl-9" aria-label="Search" />
            </div>
          )}
          {filters.map((f) => (
            <Select key={f.key} value={fv[f.key] ?? ""} onChange={(e) => { setFv({ ...fv, [f.key]: e.target.value }); setPage(1); }} className="h-9 sm:w-44" aria-label={f.label}>
              <option value="">{f.label}: All</option>
              {f.options.map((o) => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </Select>
          ))}
          {toolbar && <div className="flex gap-2 sm:ml-auto">{toolbar}</div>}
        </div>
      )}
      {filtered.length === 0 ? (
        <EmptyState title={rows.length === 0 ? empty?.title ?? "Nothing here yet" : "No matching records"} message={rows.length === 0 ? empty?.message : "Try a different search or filter."} action={rows.length === 0 ? empty?.action : undefined} />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-neutral-100 bg-neutral-50/70 text-left text-[11px] font-semibold uppercase tracking-wide text-neutral-500">
                {columns.map((c) => (
                  <th key={c.key} className={cn("px-4 py-2.5 font-semibold", c.align === "right" && "text-right", c.align === "center" && "text-center", c.hideOnMobile && "hidden md:table-cell")}>
                    {c.label ? (
                      <button
                        type="button"
                        className={cn("inline-flex items-center gap-1 hover:text-neutral-900", c.align === "right" && "flex-row-reverse")}
                        onClick={() => setSort((s) => (s?.key === c.key ? (s.dir === 1 ? { key: c.key, dir: -1 } : null) : { key: c.key, dir: 1 }))}
                      >
                        {c.label}
                        {sort?.key === c.key ? sort.dir === 1 ? <ArrowUp className="size-3" /> : <ArrowDown className="size-3" /> : <ChevronsUpDown className="size-3 opacity-40" />}
                      </button>
                    ) : null}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100">
              {visible.map((r) => (
                <tr key={r.id} className={cn("transition-colors hover:bg-neutral-50/80", rowClassName?.(r))}>
                  {columns.map((c) => (
                    <td key={c.key} className={cn("px-4 py-3 align-middle text-neutral-700", c.align === "right" && "text-right tabular-nums", c.align === "center" && "text-center", c.hideOnMobile && "hidden md:table-cell", c.className)}>
                      {c.render ? c.render(r) : String((r as Record<string, unknown>)[c.key] ?? "—")}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {filtered.length > pageSize && (
        <div className="no-print flex items-center justify-between border-t border-neutral-100 px-4 py-3 text-xs text-neutral-500">
          <span>
            Showing {(cur - 1) * pageSize + 1}–{Math.min(cur * pageSize, filtered.length)} of {filtered.length}
          </span>
          <div className="flex gap-1">
            <button className="grid size-8 place-items-center rounded-lg ring-1 ring-inset ring-neutral-200 hover:bg-neutral-50 disabled:opacity-40" disabled={cur <= 1} onClick={() => setPage(cur - 1)} aria-label="Previous page">
              <ChevronLeft className="size-4" />
            </button>
            <button className="grid size-8 place-items-center rounded-lg ring-1 ring-inset ring-neutral-200 hover:bg-neutral-50 disabled:opacity-40" disabled={cur >= pages} onClick={() => setPage(cur + 1)} aria-label="Next page">
              <ChevronRight className="size-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
