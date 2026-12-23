import { holidayOn, mondayOf, plus } from "./projection-model";

/** Company Scorecard math: each brand's weeks (Monday to Sunday) against the same weeks one and two years back. */

export type ScoreRow = { store_id: string; business_date: string; net_sales: number; order_count: number | null };
export type Measure = "sales" | "customers";
/** What the page shows: the two counted numbers, and average check worked out from them. */
export type Shown = Measure | "check";
/** One earlier year. `now` is this year on the same store-days, so a missing report never bends the percent. */
export type Past = { then: number; now: number; reports: number };
export type Figures = { now: number; past: Past[] };
export type Week = {
  start: string;
  /** Days with at least one report in, oldest first. */
  days: string[];
  /** Store reports in this year, and how many those days should have. */
  reports: number;
  expected: number;
  total: Record<Measure, Figures>;
  byStore: Map<string, Record<Measure, Figures>>;
};

/** Finished weeks in the trend. The EOS habit is a rolling 12 weeks. */
export const TREND_WEEKS = 12;
/** 52 and 104 weeks back, so Monday lines up with Monday. */
export const BACK = [364, 728] as const;

const zero = (): Figures => ({ now: 0, past: BACK.map(() => ({ then: 0, now: 0, reports: 0 })) });
const zeros = (): Record<Measure, Figures> => ({ sales: zero(), customers: zero() });

/** First day the scorecard reads this year. Earlier years start BACK days before it. */
export const firstDay = (today: string) => plus(mondayOf(today), -7 * TREND_WEEKS);

/** The finished weeks plus the week in progress, oldest first. A day still missing this year is left out of every year. */
export function buildWeeks(rows: ScoreRow[], storeIds: string[], today: string): Week[] {
  const at = new Map(rows.map((r) => [`${r.store_id} ${r.business_date}`, r]));
  const value = (r: ScoreRow, k: Measure) => (k === "sales" ? Number(r.net_sales) : r.order_count ?? 0);
  return Array.from({ length: TREND_WEEKS + 1 }, (_, i) => plus(firstDay(today), i * 7)).map((start) => {
    const week: Week = { start, days: [], reports: 0, expected: 0, total: zeros(), byStore: new Map(storeIds.map((id) => [id, zeros()])) };
    for (let d = 0; d < 7; d++) {
      const day = plus(start, d);
      if (day >= today) break;
      let any = false;
      for (const id of storeIds) {
        const now = at.get(`${id} ${day}`);
        if (!now) continue;
        any = true;
        week.reports++;
        for (const k of ["sales", "customers"] as const) {
          for (const f of [week.total[k], week.byStore.get(id)![k]]) {
            f.now += value(now, k);
            BACK.forEach((back, y) => {
              const then = at.get(`${id} ${plus(day, -back)}`);
              if (!then) return;
              f.past[y].then += value(then, k);
              f.past[y].now += value(now, k);
              f.past[y].reports++;
            });
          }
        }
      }
      if (any) week.days.push(day);
    }
    week.expected = week.days.length * storeIds.length;
    return week;
  });
}

/** Several weeks added together. */
export const addUp = (list: Figures[]): Figures => list.reduce((a, f) => ({
  now: a.now + f.now,
  past: a.past.map((p, y) => ({ then: p.then + f.past[y].then, now: p.now + f.past[y].now, reports: p.reports + f.past[y].reports })),
}), zero());

/** One row of the scorecard. Average check is sales divided by customers, over the same store-days. */
export function figures(t: Record<Measure, Figures>, k: Shown): Figures {
  if (k !== "check") return t[k];
  const per = (sales: number, customers: number) => (customers > 0 ? sales / customers : 0);
  return {
    now: per(t.sales.now, t.customers.now),
    past: t.sales.past.map((p, y) => ({ then: per(p.then, t.customers.past[y].then), now: per(p.now, t.customers.past[y].now), reports: p.reports })),
  };
}

/** Holidays that some years have on the week's days and others don't. Index 0 is this year, then BACK. */
export function unevenHolidays(week: Week): { year: number; name: string; day: string }[] {
  const found = [0, ...BACK].flatMap((back, year) => week.days.flatMap((d) => {
    const day = plus(d, -back), name = holidayOn(day)?.name;
    return name ? [{ year, name, day }] : [];
  }));
  return found.filter((f) => new Set(found.filter((x) => x.name === f.name).map((x) => x.year)).size <= BACK.length);
}
