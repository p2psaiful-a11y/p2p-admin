import "server-only";
import ExcelJS from "exceljs";
import { jsPDF } from "jspdf";
import { autoTable } from "jspdf-autotable";
import type { ReportResult } from "./reports";
import { fmtDateTime } from "../format";

const money = (n: unknown) => (n === null || n === undefined || n === "" ? "" : Number(n).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 }));

function cell(r: ReportResult, row: Record<string, unknown>, key: string) {
  const col = r.columns.find((c) => c.key === key)!;
  const v = row[key];
  if (col.type === "money") return money(v);
  return v === null || v === undefined ? "" : String(v);
}

function totalsRow(r: ReportResult) {
  if (!r.totals) return null;
  return r.columns.map((c, i) => (i === 0 ? "TOTAL" : c.key in r.totals! ? (c.type === "money" ? money(r.totals![c.key]) : String(r.totals![c.key])) : ""));
}

export function toCsv(r: ReportResult) {
  const esc = (s: string) => (/[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
  const lines = [r.columns.map((c) => esc(c.label)).join(",")];
  for (const row of r.rows) lines.push(r.columns.map((c) => esc(cell(r, row, c.key).replace(/,/g, c.type === "money" ? "" : ","))).join(","));
  const t = totalsRow(r);
  if (t) lines.push(t.map((x) => esc(x.replace(/,/g, ""))).join(","));
  return "﻿" + lines.join("\r\n");
}

export async function toXlsx(r: ReportResult, subtitle: string, company: string) {
  const wb = new ExcelJS.Workbook();
  wb.creator = "P2P Admin";
  const ws = wb.addWorksheet(r.title.slice(0, 30));
  ws.addRow([company]).font = { bold: true, size: 14 };
  ws.addRow([r.title]).font = { bold: true, size: 12 };
  ws.addRow([subtitle]).font = { color: { argb: "FF666666" } };
  ws.addRow([]);
  const header = ws.addRow(r.columns.map((c) => c.label));
  header.eachCell((c) => {
    c.font = { bold: true, color: { argb: "FFFFFFFF" } };
    c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF111111" } };
  });
  for (const row of r.rows) {
    ws.addRow(r.columns.map((c) => (c.type === "money" || c.type === "number" ? (row[c.key] === null ? null : Number(row[c.key])) : row[c.key])));
  }
  if (r.totals) {
    const t = ws.addRow(r.columns.map((c, i) => (i === 0 ? "TOTAL" : c.key in r.totals! ? r.totals![c.key] : null)));
    t.font = { bold: true };
  }
  r.columns.forEach((c, i) => {
    const col = ws.getColumn(i + 1);
    col.width = Math.min(45, Math.max(c.label.length + 4, ...r.rows.slice(0, 200).map((x) => String(x[c.key] ?? "").length + 2)));
    if (c.type === "money") col.numFmt = "#,##0.00";
  });
  return Buffer.from(await wb.xlsx.writeBuffer());
}

export function toPdf(r: ReportResult, subtitle: string, company: string) {
  const wide = r.columns.length > 6;
  const doc = new jsPDF({ orientation: wide ? "landscape" : "portrait", unit: "pt", format: "a4" });
  const w = doc.internal.pageSize.getWidth();
  doc.setFillColor(17, 17, 17);
  doc.rect(0, 0, w, 64, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(15);
  doc.text(company, 40, 30);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.text("P2P Admin · Administration Management", 40, 48);
  doc.setTextColor(17, 17, 17);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(13);
  doc.text(r.title, 40, 92);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(100, 100, 100);
  doc.text(subtitle, 40, 108);
  const t = totalsRow(r);
  autoTable(doc, {
    startY: 122,
    head: [r.columns.map((c) => c.label)],
    body: r.rows.map((row) => r.columns.map((c) => cell(r, row, c.key))),
    foot: t ? [t] : undefined,
    theme: "grid",
    styles: { fontSize: 8, cellPadding: 4, lineColor: [220, 220, 220], textColor: [30, 30, 30] },
    headStyles: { fillColor: [17, 17, 17], textColor: 255, fontStyle: "bold" },
    footStyles: { fillColor: [240, 240, 240], textColor: 20, fontStyle: "bold" },
    alternateRowStyles: { fillColor: [250, 250, 250] },
    columnStyles: Object.fromEntries(r.columns.map((c, i) => [i, c.type === "money" || c.type === "number" ? { halign: "right" } : {}])),
    margin: { left: 40, right: 40 },
    didDrawPage: () => {
      const h = doc.internal.pageSize.getHeight();
      doc.setFontSize(8);
      doc.setTextColor(140, 140, 140);
      doc.text(`Generated ${fmtDateTime(new Date())} (Asia/Dhaka) · Amounts in BDT`, 40, h - 20);
      doc.text(`Page ${doc.getNumberOfPages()}`, w - 80, h - 20);
    },
  });
  return Buffer.from(doc.output("arraybuffer"));
}
