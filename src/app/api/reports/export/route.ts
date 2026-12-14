import { route, badRequest, forbidden } from "@/lib/api";
import { clientIp } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { prisma } from "@/lib/db";
import { REPORTS, REPORT_PERM, runReport, type ReportKey } from "@/lib/services/reports";
import { toCsv, toPdf, toXlsx } from "@/lib/services/export";
import { logActivity } from "@/lib/audit";
import { getSettings } from "@/lib/settings";
import { fmtDate, parseDhakaDate } from "@/lib/format";

export const GET = route("reports.export", async (req, user) => {
  const sp = new URL(req.url).searchParams;
  const type = sp.get("type") as ReportKey;
  const format = sp.get("format") ?? "csv";
  if (!REPORTS.some((r) => r.key === type)) throw badRequest("Unknown report");
  if (!can(user, REPORT_PERM[type])) throw forbidden();
  const date = /^\d{4}-\d{2}-\d{2}$/;
  const f = {
    from: date.test(sp.get("from") ?? "") ? sp.get("from")! : undefined,
    to: date.test(sp.get("to") ?? "") ? sp.get("to")! : undefined,
    concernId: sp.get("concernId") || undefined,
    categoryId: sp.get("categoryId") || undefined,
  };
  const r = await runReport(type, f);
  const [concern, category, settings] = await Promise.all([
    f.concernId ? prisma.concern.findUnique({ where: { id: f.concernId } }) : null,
    f.categoryId ? prisma.category.findUnique({ where: { id: f.categoryId } }) : null,
    getSettings(),
  ]);
  const subtitle = [
    f.from || f.to ? `Period: ${f.from ? fmtDate(parseDhakaDate(f.from)) : "start"} – ${f.to ? fmtDate(parseDhakaDate(f.to)) : "today"}` : "Period: all time",
    concern ? `Concern: ${concern.name}` : "All concerns",
    category ? `Category: ${category.name}` : null,
  ]
    .filter(Boolean)
    .join("  ·  ");
  const base = `${type}-${new Date().toISOString().slice(0, 10)}`;
  await logActivity({ userId: user.id, action: "EXPORT", entityType: "Report", description: `Exported ${r.title} as ${format.toUpperCase()}`, ip: await clientIp() });
  if (format === "xlsx") {
    const buf = await toXlsx(r, subtitle, settings.companyName);
    return new Response(new Uint8Array(buf), { headers: { "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "Content-Disposition": `attachment; filename="${base}.xlsx"` } });
  }
  if (format === "pdf") {
    const buf = toPdf(r, subtitle, settings.companyName);
    return new Response(new Uint8Array(buf), { headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="${base}.pdf"` } });
  }
  return new Response(toCsv(r), { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${base}.csv"` } });
});
