/**
 * Sales projection math. No database or weather calls here, so it can be tested against past weeks.
 *
 *   projected day = usual sales for that weekday  (average of its last 6 normal ones)
 *                 x recent pace                   (last 7 days vs usual, 70% of the difference)
 *                 x holiday                       (how that holiday has run at that store)
 *                 x weather                       (temperature vs normal for the date, rain, snow)
 *
 * Every constant below was measured on the four Dairy Queens, Nov 2024 to Dec 2026.
 */

export type SalesDay = { date: string; net: number };
/** The forecast fields the math needs. */
export type WeatherInput = { highF: number | null; precipPct: number | null; snowIn: number | null; summary: string };

export type DayProjection =
  | { kind: "projected"; projected: number; low: number; high: number; holiday: string | null; note: string | null }
  | { kind: "closed"; holiday: string | null; note: string }
  | { kind: "unknown" };

/** 6 same weekdays, looking back one extra week so a holiday or snow day can be replaced. */
export const LOOKBACK_DAYS = 49;
const SAME_WEEKDAYS = 6;
const MIN_WEEKDAYS = 3;
const PACE_DAYS = 7;
const PACE_WEIGHT = 0.7;

// ---------- dates (all YYYY-MM-DD, handled as UTC) ----------
const ms = (d: string) => Date.parse(d + "T00:00:00Z");
export const plus = (d: string, n: number) => new Date(ms(d) + n * 864e5).toISOString().slice(0, 10);
export const weekday = (d: string) => new Date(ms(d)).getUTCDay();
const weekdayName = (d: string) => new Date(ms(d)).toLocaleDateString("en-US", { weekday: "long", timeZone: "UTC" });
/** Monday of the date's week. */
export const mondayOf = (d: string) => plus(d, -((weekday(d) + 6) % 7));

// ---------- holidays ----------
type Holiday = { name: string; closed?: true; factor?: Record<string, number>; /** half-width of the range */ spread?: number };

const f = (dq17490: number, dq17599: number, dq18968: number, dq19324: number) => ({ dq17490, dq17599, dq18968, dq19324 });
// Sales vs a normal same weekday: half the store's own past holidays, half the four-store average.
const H = {
  newYear: { name: "New Year's Day", factor: f(0.89, 0.91, 0.9, 1.18), spread: 0.2 },
  valentine: { name: "Valentine's Day", factor: f(1.49, 1.43, 1.46, 1.35), spread: 0.25 },
  presidents: { name: "Presidents' Day", factor: f(1.16, 1.18, 1.19, 1.14), spread: 0.2 },
  easter: { name: "Easter", factor: f(0.85, 0.83, 0.9, 0.86), spread: 0.2 },
  mothers: { name: "Mother's Day" },
  memorial: { name: "Memorial Day" },
  july4: { name: "July 4th", factor: f(0.9, 0.92, 0.91, 1.12), spread: 0.2 },
  labor: { name: "Labor Day", factor: f(1.07, 1.16, 1.13, 1.24), spread: 0.2 },
  thanksEve: { name: "Day before Thanksgiving" },
  thanks: { name: "Thanksgiving", closed: true },
  blackFriday: { name: "Day after Thanksgiving", factor: f(0.71, 0.77, 0.68, 0.74), spread: 0.2 },
  xmasEve: { name: "Christmas Eve", factor: f(0.52, 0.47, 0.58, 0.44), spread: 0.3 },
  xmas: { name: "Christmas Day", closed: true },
  dayAfterXmas: { name: "Day after Christmas", factor: f(0.84, 0.93, 0.88, 0.94), spread: 0.3 },
  nye: { name: "New Year's Eve", factor: f(0.94, 0.96, 0.93, 1.08), spread: 0.2 },
} satisfies Record<string, Holiday>;

/** nth weekday of a month (month 1-12, wd 0=Sunday). */
function nth(y: number, month: number, wd: number, n: number) {
  const first = `${y}-${String(month).padStart(2, "0")}-01`;
  return plus(first, ((wd - weekday(first) + 7) % 7) + 7 * (n - 1));
}
function easterOf(y: number) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100;
  const h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const n = h + l - 7 * m + 114;
  return `${y}-${String(Math.floor(n / 31)).padStart(2, "0")}-${String((n % 31) + 1).padStart(2, "0")}`;
}
const byYear = new Map<number, Map<string, Holiday>>();
export function holidayOn(date: string): Holiday | null {
  const y = Number(date.slice(0, 4));
  let m = byYear.get(y);
  if (!m) {
    const thanks = nth(y, 11, 4, 4);
    m = new Map<string, Holiday>([
      [`${y}-01-01`, H.newYear], [`${y}-02-14`, H.valentine], [nth(y, 2, 1, 3), H.presidents], [easterOf(y), H.easter],
      [nth(y, 5, 0, 2), H.mothers], [plus(nth(y, 6, 1, 1), -7), H.memorial], [`${y}-07-04`, H.july4], [nth(y, 9, 1, 1), H.labor],
      [plus(thanks, -1), H.thanksEve], [thanks, H.thanks], [plus(thanks, 1), H.blackFriday],
      [`${y}-12-24`, H.xmasEve], [`${y}-12-25`, H.xmas], [`${y}-12-26`, H.dayAfterXmas], [`${y}-12-31`, H.nye],
    ]);
    byYear.set(y, m);
  }
  return m.get(date) ?? null;
}

// ---------- weather ----------
/** Normal daily high, fitted to airport records (Roanoke for the Franklin County stores, Danville for Danville). */
const NORMAL_HIGH: Record<string, [number, number, number]> = { dq19324: [71.8, -19.0, -4.7], default: [69.4, -19.7, -4.9] };
export function normalHigh(storeId: string, date: string) {
  const [c, a, b] = NORMAL_HIGH[storeId] ?? NORMAL_HIGH.default;
  const day = (ms(date) - ms(date.slice(0, 4) + "-01-01")) / 864e5 + 1;
  const t = (2 * Math.PI * day) / 365.25;
  return c + a * Math.cos(t) + b * Math.sin(t);
}
const WARMER_PER_10F = 0.057; // below 80F: every 10F warmer than normal adds about 6%
const HOT_PER_10F = 0.015; // above 80F it barely matters
const RAIN = -0.041; // a wet day (0.1" or more) vs a dry one
const SNOW = -0.25; // half an inch of snow or more
const USUAL_RAIN_CHANCE = 0.2; // already baked into the 6-week average

export function weatherEffect(storeId: string, date: string, w: WeatherInput | null): { factor: number; note: string | null } {
  if (!w) return { factor: 1, note: null };
  let effect = 0;
  const notes: string[] = [];
  if (w.highF != null) {
    const n = normalHigh(storeId, date);
    const t = (WARMER_PER_10F * (Math.min(w.highF, 80) - Math.min(n, 80)) + HOT_PER_10F * (Math.max(w.highF, 80) - Math.max(n, 80))) / 10;
    effect += Math.max(-0.15, Math.min(0.15, t));
    const diff = Math.round(w.highF - n);
    if (Math.abs(t) >= 0.03) notes.push(`${Math.abs(diff)}° ${diff > 0 ? "warmer" : "colder"} than normal`);
  }
  const chance = (w.precipPct ?? USUAL_RAIN_CHANCE * 100) / 100;
  const snowy = /snow|sleet|freezing|ice|wintry|blizzard/i.test(w.summary);
  if ((w.snowIn ?? 0) >= 0.5) {
    effect += SNOW * Math.max(chance, 0.5);
    notes.push(`about ${w.snowIn}" of snow possible`);
  } else if (snowy && w.snowIn == null) {
    effect += (SNOW * chance) / 2; // wording only, no amount yet
    if (chance >= 0.3) notes.push("chance of snow or ice");
  } else {
    effect += RAIN * (chance - USUAL_RAIN_CHANCE);
    if (chance >= 0.6) notes.push("rain likely");
  }
  return { factor: 1 + effect, note: notes.length ? notes.join(", ") : null };
}

// ---------- projection ----------
const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;
const median = (v: number[]) => {
  const s = [...v].sort((a, b) => a - b), m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
/** 8 of 10 normal days have landed inside these multiples of the projection. */
const RANGE = { low: 0.85, high: 1.16 };

/**
 * Project one store. `history` is its daily net sales before `today`; later days are ignored.
 * Returns a function so the store's baseline is worked out once per week.
 */
export function projector(storeId: string, history: SalesDay[], today: string) {
  const start = plus(today, -LOOKBACK_DAYS);
  const recent = history.filter((d) => d.date >= start && d.date < today).sort((a, b) => b.date.localeCompare(a.date));
  const ordinary = recent.filter((d) => !holidayOn(d.date));

  // A normal day is open, not a holiday, and at least half of what that weekday usually does (snow, early closing).
  const open = ordinary.filter((d) => d.net > 0);
  const normal = open.filter((d) => d.net >= 0.5 * median(open.filter((x) => weekday(x.date) === weekday(d.date)).map((x) => x.net)));
  const usual = [0, 1, 2, 3, 4, 5, 6].map((wd) => {
    const v = normal.filter((d) => weekday(d.date) === wd).slice(0, SAME_WEEKDAYS).map((d) => d.net);
    return v.length >= MIN_WEEKDAYS ? mean(v) : null;
  });

  const paceDays = normal.filter((d) => d.date >= plus(today, -PACE_DAYS) && usual[weekday(d.date)] != null);
  const pace = paceDays.length >= 4
    ? 1 + PACE_WEIGHT * (paceDays.reduce((a, d) => a + d.net, 0) / paceDays.reduce((a, d) => a + usual[weekday(d.date)]!, 0) - 1)
    : 1;

  const shut = ordinary.length >= 3 && ordinary.slice(0, 3).every((d) => d.net === 0);

  return (date: string, weather: WeatherInput | null): DayProjection => {
    const hol = holidayOn(date);
    const holiday = hol?.name ?? null;
    if (hol?.closed) return { kind: "closed", holiday, note: `Closed for ${hol.name}` };
    if (shut) return { kind: "closed", holiday, note: "No sales on the last 3 days reported" };
    const same = ordinary.filter((d) => weekday(d.date) === weekday(date)).slice(0, 2);
    if (same.length === 2 && same.every((d) => d.net === 0)) return { kind: "closed", holiday, note: `Closed the last 2 ${weekdayName(date)}s` };

    const base = usual[weekday(date)];
    if (base == null) return { kind: "unknown" };
    const hf = hol?.factor?.[storeId] ?? 1;
    const wx = weatherEffect(storeId, date, weather);
    const projected = base * pace * hf * wx.factor;
    const s = hol?.spread;
    const notes = [hf !== 1 ? `${holiday} usually runs ${Math.round(hf * 100)}% of a normal ${weekdayName(date)}` : null, wx.note].filter(Boolean);
    return {
      kind: "projected",
      projected,
      low: projected * (s ? 1 - s : RANGE.low),
      high: projected * (s ? 1 + s : RANGE.high),
      holiday,
      note: notes.length ? notes.join("; ") : null,
    };
  };
}
