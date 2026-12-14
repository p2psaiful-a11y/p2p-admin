import Link from "next/link";
import { BarChart3, FileDown, FileSpreadsheet, FileText } from "lucide-react";
import { requirePage } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { Card } from "@/components/ui/card";
import { PageHeader, EmptyState } from "@/components/ui/misc";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/field";
import { Icon } from "@/components/ui/icon";
import { PrintButton } from "@/components/ui/print-button";
import { REPORTS, REPORT_PERM, runReport, type ReportKey } from "@/lib/services/reports";
import { bdt, dhakaNow, fmtDate, fmtDateTime, parseDhakaDate } from "@/lib/format";
import { getSettings } from "@/lib/settings";
import { cn } from "@/lib/cn";

export const metadata = { title: "Reports" };

const d = (y: number, m: number, day: number) => new Date(Date.UTC(y, m, day)).toISOString().slice(0, 10);

export default async function ReportsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const user = await requirePage("reports.view");
  const available = REPORTS.filter((r) => user.perms.has(REPORT_PERM[r.key]));
  const type = (available.find((r) => r.key === sp.type)?.key ?? available[0]?.key) as ReportKey | undefined;
  const [concerns, categories, settings] = await Promise.all([
    prisma.concern.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
    prisma.category.findMany({ orderBy: { sortOrder: "asc" }, select: { id: true, name: true } }),
    getSettings(),
  ]);
  const valid = (s?: string) => (s && /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : undefined);
  const f = { from: valid(sp.from), to: valid(sp.to), concernId: sp.concern || undefined, categoryId: sp.category || undefined };
  const result = type ? await runReport(type, f) : null;
  const { year, month0 } = dhakaNow();
  const presets = [
    { label: "This month", from: d(year, month0, 1), to: d(year, month0 + 1, 0) },
    { label: "Last month", from: d(year, month0 - 1, 1), to: d(year, month0, 0) },
    { label: "Last 3 months", from: d(year, month0 - 2, 1), to: d(year, month0 + 1, 0) },
    { label: "This year", from: d(year, 0, 1), to: d(year, 11, 31) },
    { label: "All time", from: "", to: "" },
  ];
  const qs = (extra: Record<string, string>) => {
    const u = new URLSearchParams();
    if (type) u.set("type", type);
    if (f.from) u.set("from", f.from);
    if (f.to) u.set("to", f.to);
    if (f.concernId) u.set("concern", f.concernId);
    if (f.categoryId) u.set("category", f.categoryId);
    for (const [k, v] of Object.entries(extra)) {
      if (v) u.set(k, v);
      else u.delete(k);
    }
    return u.toString();
  };
  const exportQs = (format: string) => {
    const u = new URLSearchParams({ type: type ?? "", format });
    if (f.from) u.set("from", f.from);
    if (f.to) u.set("to", f.to);
    if (f.concernId) u.set("concernId", f.concernId);
    if (f.categoryId) u.set("categoryId", f.categoryId);
    return `/api/reports/export?${u.toString()}`;
  };
  const concernName = concerns.find((c) => c.id === f.concernId)?.name;
  const categoryName = categories.find((c) => c.id === f.categoryId)?.name;
  const canExport = user.perms.has("reports.export");

  return (
    <>
      <PageHeader
        icon={BarChart3}
        title="Reports & Analytics"
        description="Live reports from the database. Filter by date, concern and category, then export or print."
        actions={
          result && (
            <>
              <PrintButton />
              {canExport && (
                <>
                  <a href={exportQs("xlsx")} className="inline-flex h-10 items-center gap-2 rounded-xl bg-white px-4 text-sm font-medium shadow-sm ring-1 ring-inset ring-neutral-200 hover:bg-neutral-50"><FileSpreadsheet className="size-4" /> Excel</a>
                  <a href={exportQs("pdf")} className="inline-flex h-10 items-center gap-2 rounded-xl bg-white px-4 text-sm font-medium shadow-sm ring-1 ring-inset ring-neutral-200 hover:bg-neutral-50"><FileText className="size-4" /> PDF</a>
                  <a href={exportQs("csv")} className="inline-flex h-10 items-center gap-2 rounded-xl bg-neutral-950 px-4 text-sm font-medium text-white shadow-sm hover:bg-neutral-800"><FileDown className="size-4" /> CSV</a>
                </>
              )}
            </>
          )
        }
      />
      <div className="grid gap-6 lg:grid-cols-[250px_1fr]">
        <Card className="no-print h-fit p-2">
          {available.map((r) => (
            <Link key={r.key} href={`/reports?${qs({ type: r.key })}`} className={cn("flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium transition", r.key === type ? "bg-neutral-950 text-white" : "text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900")}>
              <Icon name={r.icon} className="size-4" /> {r.label}
            </Link>
          ))}
        </Card>
        <div className="min-w-0 space-y-4">
          <Card className="no-print p-4">
            <form action="/reports" className="grid grid-cols-2 gap-2 md:grid-cols-5">
              <input type="hidden" name="type" value={type} />
              <Input type="date" name="from" defaultValue={f.from} aria-label="From date" className="h-9" />
              <Input type="date" name="to" defaultValue={f.to} aria-label="To date" className="h-9" />
              <Select name="concern" defaultValue={f.concernId ?? ""} className="h-9">
                <option value="">All concerns</option>
                {concerns.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </Select>
              <Select name="category" defaultValue={f.categoryId ?? ""} className="h-9">
                <option value="">All categories</option>
                {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </Select>
              <Button type="submit" size="sm" className="h-9">Apply filters</Button>
            </form>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {presets.map((p) => (
                <Link key={p.label} href={`/reports?${qs({ from: p.from, to: p.to })}`} className={cn("rounded-full px-3 py-1 text-xs font-medium ring-1 ring-inset", (f.from ?? "") === p.from && (f.to ?? "") === p.to ? "bg-neutral-950 text-white ring-neutral-950" : "text-neutral-600 ring-neutral-200 hover:ring-neutral-400")}>
                  {p.label}
                </Link>
              ))}
            </div>
          </Card>

          {!result ? (
            <Card><EmptyState title="No reports available for your role" /></Card>
          ) : (
            <Card className="print-full overflow-hidden">
              <div className="border-b border-neutral-100 px-6 py-5">
                <p className="text-xs font-semibold uppercase tracking-wider text-neutral-400">{settings.companyName}</p>
                <h2 className="mt-1 text-lg font-semibold">{result.title}</h2>
                <p className="mt-1 text-xs text-neutral-500">
                  {f.from || f.to ? `${f.from ? fmtDate(parseDhakaDate(f.from)) : "Beginning"} – ${f.to ? fmtDate(parseDhakaDate(f.to)) : "today"}` : "All time"} · {concernName ?? "All concerns"}
                  {categoryName && ` · ${categoryName}`} · Generated {fmtDateTime(new Date())} · Amounts in BDT
                </p>
              </div>
              {result.rows.length === 0 ? (
                <EmptyState title="No data for these filters" message="Try a wider date range or remove filters." />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-neutral-100 bg-neutral-50/70 text-left text-[11px] font-semibold uppercase tracking-wide text-neutral-500">
                        {result.columns.map((c) => (
                          <th key={c.key} className={cn("whitespace-nowrap px-4 py-2.5", (c.type === "money" || c.type === "number") && "text-right")}>{c.label}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-100">
                      {result.rows.map((row, i) => (
                        <tr key={i} className="hover:bg-neutral-50">
                          {result.columns.map((c) => (
                            <td key={c.key} className={cn("px-4 py-2.5", (c.type === "money" || c.type === "number") && "whitespace-nowrap text-right tabular-nums", c.key === "trackingId" && "whitespace-nowrap font-mono text-xs")}>
                              {row[c.key] === null || row[c.key] === undefined ? "—" : c.type === "money" ? bdt(row[c.key]) : c.key === "share" ? `${row[c.key]}%` : String(row[c.key])}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                    {result.totals && (
                      <tfoot>
                        <tr className="border-t-2 border-neutral-900 bg-neutral-50 font-semibold">
                          {result.columns.map((c, i) => (
                            <td key={c.key} className={cn("whitespace-nowrap px-4 py-3", (c.type === "money" || c.type === "number") && "text-right tabular-nums")}>
                              {i === 0 ? `Total (${result.rows.length})` : c.key in result.totals! ? (c.type === "money" ? bdt(result.totals![c.key]) : result.totals![c.key]!.toLocaleString("en-IN")) : ""}
                            </td>
                          ))}
                        </tr>
                      </tfoot>
                    )}
                  </table>
                </div>
              )}
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
