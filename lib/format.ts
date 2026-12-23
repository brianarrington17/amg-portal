export const TZ = "America/New_York";

/** Today's date (YYYY-MM-DD) in the stores' time zone. */
export function todayET(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}

/** The stores' calendar day (YYYY-MM-DD) of a moment in time. */
export function etDay(iso: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(iso));
}

export function addDays(ymd: string, n: number): string {
  const [y, m, d] = ymd.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + n));
  return dt.toISOString().slice(0, 10);
}

export function isYmd(s: unknown): s is string {
  return typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s + "T00:00:00Z"));
}

export function niceDate(ymd: string, opts: Intl.DateTimeFormatOptions = { weekday: "short", month: "short", day: "numeric" }): string {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-US", { ...opts, timeZone: "UTC" });
}

/** "3:45" or "225" -> 225 seconds. null when blank, NaN when invalid. */
export function toSec(v: FormDataEntryValue | null | undefined): number | null {
  const s = String(v ?? "").trim();
  if (!s) return null;
  if (s.includes(":")) {
    const [m, sec] = s.split(":");
    const r = Number(m) * 60 + Number(sec);
    return Number.isFinite(r) && r >= 0 && Number(sec) < 60 ? r : NaN;
  }
  const n = Number(s);
  return Number.isFinite(n) && n >= 0 ? n : NaN;
}

export function toNum(v: FormDataEntryValue | null | undefined): number | null {
  const s = String(v ?? "").replace(/[$,\s]/g, "");
  if (!s) return null;
  const n = Number(s);
  return Number.isFinite(n) && n >= 0 ? n : NaN;
}

export function mss(s: number | null | undefined): string {
  if (s == null || !Number.isFinite(Number(s))) return "–";
  const r = Math.round(Number(s));
  return `${Math.floor(r / 60)}:${String(r % 60).padStart(2, "0")}`;
}

export const int = (n: number | null | undefined) => (n == null ? "–" : Math.round(Number(n)).toLocaleString("en-US"));
export const money = (n: number | null | undefined) => (n == null ? "–" : "$" + Math.round(Number(n)).toLocaleString("en-US"));
