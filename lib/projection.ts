import type { createClient } from "@/lib/supabase/server";
import type { Store } from "@/lib/data";
import { todayET } from "@/lib/format";
import { LOOKBACK_DAYS, mondayOf, plus, projector, type SalesDay } from "@/lib/projection-model";
import { getForecasts, type DayWeather } from "@/lib/weather";

/**
 * "What to expect for the rest of this week": sales so far, projected sales and weather, Monday to Sunday, per store.
 * The math is in projection-model.ts and the forecast in weather.ts.
 */

export type OutlookDay = {
  date: string;
  /** actual: sales are in. waiting: day is over, report not in yet. projected: today or later. closed: no sales expected. */
  kind: "actual" | "waiting" | "projected" | "closed";
  net: number | null;
  projected: number | null;
  /** About 8 of 10 normal days land between low and high. */
  low: number | null;
  high: number | null;
  holiday: string | null;
  weather: DayWeather | null;
  /** Plain reason the number was moved up or down, ready to show. */
  note: string | null;
};

export type Outlook = {
  storeId: string;
  /** coming_soon: this store has no daily sales source yet. error: sales could not be read just now. */
  status: "ready" | "coming_soon" | "not_enough_history" | "error";
  weekStart: string;
  weekEnd: string;
  today: string;
  days: OutlookDay[];
  /** Actual sales on file this week. */
  weekToDate: number;
  daysReported: number;
  /** Today through Sunday, plus any finished day still waiting on its report. */
  projectedRest: number | null;
  projectedRestLow: number | null;
  projectedRestHigh: number | null;
  /** weekToDate + projectedRest */
  projectedWeek: number | null;
  /** Every day the weather service forecasts (about 7), so it can run past Sunday. */
  weather: DayWeather[];
  weatherUpdatedAt: string | null;
  weatherError: boolean;
};

/** A total is steadier than a single day. Measured half-widths for 1, 2 and 3+ days left. */
const REST_RANGE = [0.155, 0.145, 0.12];

type Row = { store_id: string; business_date: string; net_sales: number };

export async function getOutlook(supabase: Awaited<ReturnType<typeof createClient>>, stores: Store[]): Promise<Outlook[]> {
  const today = todayET();
  const weekStart = mondayOf(today);
  const weekEnd = plus(weekStart, 6);
  // Daily sales come from the PAR reports, so only Dairy Queens have them for now.
  const withSales = stores.filter((s) => s.brand === "DQ").map((s) => s.id);

  const [forecasts, sales] = await Promise.all([
    getForecasts(stores.map((s) => s.id)),
    withSales.length
      ? supabase
          .from("sales_daily")
          .select("store_id,business_date,net_sales")
          .in("store_id", withSales)
          .gte("business_date", plus(today, -LOOKBACK_DAYS))
          .lt("business_date", today)
      : null,
  ]);

  const history = new Map<string, SalesDay[]>(withSales.map((id) => [id, []]));
  for (const r of (sales?.data ?? []) as Row[]) history.get(r.store_id)?.push({ date: r.business_date, net: Number(r.net_sales) });

  return stores.map((store) => {
    const forecast = forecasts.get(store.id) ?? null;
    const out: Outlook = {
      storeId: store.id, status: "coming_soon", weekStart, weekEnd, today, days: [],
      weekToDate: 0, daysReported: 0, projectedRest: null, projectedRestLow: null, projectedRestHigh: null, projectedWeek: null,
      weather: (forecast?.days ?? []).filter((d) => d.date >= today),
      weatherUpdatedAt: forecast?.updatedAt ?? null,
      weatherError: !forecast,
    };
    const past = history.get(store.id);
    if (!past) return out;
    if (sales?.error) return { ...out, status: "error" };

    const project = projector(store.id, past, today);
    const actual = new Map(past.map((d) => [d.date, d.net]));
    const weather = new Map(out.weather.map((d) => [d.date, d]));
    let rest = 0, open = 0, known = true;

    for (let date = weekStart; date <= weekEnd; date = plus(date, 1)) {
      const w = weather.get(date) ?? null;
      const net = actual.get(date) ?? null;
      const p = project(date, w);
      const blank = { date, net, projected: null, low: null, high: null, holiday: p.kind === "unknown" ? null : p.holiday, weather: w, note: null };
      if (net != null) {
        out.weekToDate += net;
        out.daysReported += 1;
        out.days.push({ ...blank, kind: "actual" });
      } else if (p.kind === "projected") {
        rest += p.projected;
        open += 1;
        out.days.push({ ...blank, kind: date < today ? "waiting" : "projected", projected: p.projected, low: p.low, high: p.high, note: p.note });
      } else if (p.kind === "closed") {
        out.days.push({ ...blank, kind: "closed", projected: 0, low: 0, high: 0, note: p.note });
      } else {
        known = false;
        out.days.push({ ...blank, kind: date < today ? "waiting" : "projected" });
      }
    }
    if (!known) return { ...out, status: "not_enough_history" };
    const spread = REST_RANGE[Math.min(open, 3) - 1] ?? 0;
    return {
      ...out, status: "ready",
      projectedRest: rest, projectedRestLow: rest * (1 - spread), projectedRestHigh: rest * (1 + spread),
      projectedWeek: out.weekToDate + rest,
    };
  });
}
