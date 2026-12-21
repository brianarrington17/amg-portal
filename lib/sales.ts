import { addDays, niceDate } from "./format";

/** One sales_daily row, only the columns the sales page reads. */
export type SalesRow = { store_id: string; business_date: string; net_sales: number; order_count: number | null };

export type PeriodKey = "day" | "week" | "w12";

export const PERIODS: { key: PeriodKey; days: number; tag: string; title: string; sub: string }[] = [
  { key: "day", days: 1, tag: "Day", title: "The day", sub: "Same weekday last year and two years ago" },
  { key: "week", days: 7, tag: "7 days", title: "Rolling 7 days", sub: "7 days ending on the day vs the matching weeks" },
  { key: "w12", days: 84, tag: "12 wks", title: "Rolling 12 weeks", sub: "84 days ending on the day vs the matching 84 days" },
];

/** Comparison years go back 364 and 728 days so weekdays line up (Sunday vs Sunday). */
export const YEAR_BACK = [0, 364, 728] as const;

export type Sum = { net: number; orders: number; days: number };

const empty = (): Sum => ({ net: 0, orders: 0, days: 0 });

export function periodRange(day: string, days: number, back: number) {
  const end = addDays(day, -back);
  return { start: addDays(end, -(days - 1)), end };
}

/** "Sun 12/20/26" for one day, "12/14–12/20/26" for a range. */
export function rangeLabel(start: string, end: string) {
  const md = (d: string) => niceDate(d, { month: "numeric", day: "numeric" });
  const yy = end.slice(2, 4);
  return start === end ? `${niceDate(end, { weekday: "short" })} ${md(end)}/${yy}` : `${md(start)}–${md(end)}/${yy}`;
}

/**
 * Totals for every period x comparison year x store.
 * sums[period][yearIndex].get(store_id) and totals[period][yearIndex] (all stores).
 */
export function summarize(rows: SalesRow[], day: string, storeIds: string[]) {
  const sums = {} as Record<PeriodKey, Map<string, Sum>[]>;
  const totals = {} as Record<PeriodKey, Sum[]>;
  for (const p of PERIODS) {
    sums[p.key] = YEAR_BACK.map(() => new Map(storeIds.map((id) => [id, empty()])));
    totals[p.key] = YEAR_BACK.map(empty);
    YEAR_BACK.forEach((back, y) => {
      const { start, end } = periodRange(day, p.days, back);
      for (const r of rows) {
        if (r.business_date < start || r.business_date > end) continue;
        const s = sums[p.key][y].get(r.store_id);
        if (!s) continue;
        const t = totals[p.key][y];
        s.net += Number(r.net_sales); t.net += Number(r.net_sales);
        s.orders += r.order_count ?? 0; t.orders += r.order_count ?? 0;
        s.days += 1; t.days += 1;
      }
    });
  }
  return { sums, totals };
}

/** % change, or null when there is nothing to compare against. */
export function pctChange(cur: number, prev: number) {
  return prev > 0 && cur > 0 ? ((cur - prev) / prev) * 100 : null;
}

export const pctText = (p: number) => `${p > 0 ? "+" : ""}${p.toFixed(1)}%`;

/** $17,547 / $123.6k for chart labels where space is tight. */
export function moneyShort(n: number) {
  return n >= 100_000 ? `$${(n / 1000).toFixed(1)}k` : "$" + Math.round(n).toLocaleString("en-US");
}
