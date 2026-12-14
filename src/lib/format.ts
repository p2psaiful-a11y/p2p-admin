export const TIMEZONE = "Asia/Dhaka";

type Num = number | string | { toString(): string } | null | undefined;

export function toNum(v: Num): number {
  if (v === null || v === undefined) return 0;
  const n = typeof v === "number" ? v : Number(v.toString());
  return Number.isFinite(n) ? n : 0;
}

/** ৳ 1,25,000.00 (BDT uses lakh grouping) */
export function bdt(v: Num, opts: { decimals?: boolean } = {}) {
  const n = toNum(v);
  const s = n.toLocaleString("en-IN", {
    minimumFractionDigits: opts.decimals === false ? 0 : 2,
    maximumFractionDigits: opts.decimals === false ? 0 : 2,
  });
  return `৳ ${s}`;
}

export function compactBdt(v: Num) {
  const n = toNum(v);
  if (Math.abs(n) >= 10000000) return `৳ ${(n / 10000000).toFixed(2)} Cr`;
  if (Math.abs(n) >= 100000) return `৳ ${(n / 100000).toFixed(2)} Lac`;
  if (Math.abs(n) >= 1000) return `৳ ${(n / 1000).toFixed(1)}K`;
  return `৳ ${n.toFixed(0)}`;
}

export function fmtDate(d: Date | string | null | undefined) {
  if (!d) return "—";
  return new Date(d).toLocaleDateString("en-GB", {
    timeZone: TIMEZONE,
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export function fmtDateTime(d: Date | string | null | undefined) {
  if (!d) return "—";
  return new Date(d).toLocaleString("en-GB", {
    timeZone: TIMEZONE,
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
}

export function fmtMonth(d: Date | string) {
  return new Date(d).toLocaleDateString("en-GB", { timeZone: TIMEZONE, month: "short", year: "numeric" });
}

/** YYYY-MM-DD in Dhaka time, for <input type="date"> */
export function isoDate(d: Date | string | null | undefined) {
  if (!d) return "";
  return new Date(d).toLocaleDateString("en-CA", { timeZone: TIMEZONE });
}

export function timeAgo(d: Date | string) {
  const s = Math.floor((Date.now() - new Date(d).getTime()) / 1000);
  if (s < 60) return "just now";
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const days = Math.floor(h / 24);
  if (days < 30) return `${days}d ago`;
  return fmtDate(d);
}

export function daysBetween(a: Date | string, b: Date | string = new Date()) {
  return Math.floor((new Date(b).getTime() - new Date(a).getTime()) / 86400000);
}

/** Start of a month in Dhaka (UTC+6, no DST) */
export function dhakaMonthStart(year: number, month0: number) {
  return new Date(Date.UTC(year, month0, 1) - 6 * 3600 * 1000);
}

export function dhakaNow() {
  const now = new Date(Date.now() + 6 * 3600 * 1000);
  return { year: now.getUTCFullYear(), month0: now.getUTCMonth(), day: now.getUTCDate() };
}

/** Parse a YYYY-MM-DD date as start of that day in Dhaka */
export function parseDhakaDate(s: string, endOfDay = false) {
  const [y, m, d] = s.split("-").map(Number);
  const t = Date.UTC(y, m - 1, d) - 6 * 3600 * 1000;
  return new Date(endOfDay ? t + 86400000 - 1 : t);
}

export function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");
}
