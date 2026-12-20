/**
 * Head-to-head drive-thru scoring, same rules as the daily Lane Scoreboard:
 * each category gives N points for 1st down to 1 for last (N = stores that reported).
 * A true tie (same value and same tiebreaker) splits the points for the places it covers.
 */

export type ScoreRow = {
  store_id: string;
  cars: number;
  total_sec: number | null;
  window_pass_pct: number | null;
  cars_over_goal: number | null;
  longest_sec: number | null;
  greet_sec: number | null;
  greet_pass_pct: number | null;
};

export type CatKey = "tet" | "cars" | "pass" | "over6" | "long" | "greet";

type Cat = {
  key: CatKey;
  chip: string;
  name: string;
  how: string;
  /** Primary value; null means the store has no number for this category and places last. */
  value: (r: ScoreRow) => number | null;
  /** Optional tiebreaker. */
  tie?: (r: ScoreRow) => number | null;
  lowerWins: boolean;
  tieLowerWins?: boolean;
};

export const over6Pct = (r: ScoreRow) => (r.cars_over_goal == null || !r.cars ? null : Math.round((r.cars_over_goal / r.cars) * 100));

export const CATS: Cat[] = [
  { key: "tet", chip: "TET", name: "Total experience time", how: "Lane total average · fastest wins", value: (r) => r.total_sec, lowerWins: true },
  { key: "cars", chip: "CARS", name: "Car counts", how: "Lane total cars · most wins", value: (r) => r.cars, lowerWins: false },
  { key: "pass", chip: "PASS", name: "Pickup window pass rate", how: "Cars under Goal A · highest % wins", value: (r) => r.window_pass_pct, lowerWins: false },
  { key: "over6", chip: "<6M", name: "Cars over 6 minutes", how: "Cars at 6:00 or more · lowest % wins (ties go to more cars)", value: over6Pct, tie: (r) => r.cars, lowerWins: true, tieLowerWins: false },
  { key: "long", chip: "LONG", name: "Longest car of the day", how: "Top lane total time · shortest wins", value: (r) => r.longest_sec, lowerWins: true },
  { key: "greet", chip: "GREET", name: "Greet time", how: "Greet average · fastest wins (ties go to higher greet pass %)", value: (r) => r.greet_sec, tie: (r) => r.greet_pass_pct, lowerWins: true, tieLowerWins: false },
];

export type Placed = { store_id: string; place: number; points: number; tied: boolean; value: number | null };
export type Result = {
  n: number;
  cats: Record<CatKey, Placed[]>;
  overall: { store_id: string; total: number; place: number; byCat: Record<CatKey, Placed> }[];
};

function cmp(a: number | null, b: number | null, lower: boolean) {
  if (a == null && b == null) return 0;
  if (a == null) return 1;
  if (b == null) return -1;
  return lower ? a - b : b - a;
}

function rank(rows: ScoreRow[], cat: Cat): Placed[] {
  const n = rows.length;
  const sorted = [...rows].sort(
    (a, b) => cmp(cat.value(a), cat.value(b), cat.lowerWins) || (cat.tie ? cmp(cat.tie(a), cat.tie(b), cat.tieLowerWins ?? true) : 0),
  );
  const out: Placed[] = [];
  for (let i = 0; i < n; ) {
    let j = i;
    const same = (x: ScoreRow, y: ScoreRow) => cat.value(x) === cat.value(y) && (!cat.tie || cat.tie(x) === cat.tie(y));
    while (j + 1 < n && same(sorted[j + 1], sorted[i])) j++;
    // Places i+1..j+1 earn n-i .. n-j points; tied stores share the average.
    const pts = ((n - i + (n - j)) / 2);
    for (let k = i; k <= j; k++) out.push({ store_id: sorted[k].store_id, place: i + 1, points: pts, tied: j > i, value: cat.value(sorted[k]) });
    i = j + 1;
  }
  return out;
}

export function score(rows: ScoreRow[]): Result {
  const n = rows.length;
  const cats = Object.fromEntries(CATS.map((c) => [c.key, rank(rows, c)])) as Record<CatKey, Placed[]>;
  const overall = rows
    .map((r) => {
      const byCat = Object.fromEntries(CATS.map((c) => [c.key, cats[c.key].find((p) => p.store_id === r.store_id)!])) as Record<CatKey, Placed>;
      return { store_id: r.store_id, total: CATS.reduce((a, c) => a + byCat[c.key].points, 0), place: 0, byCat };
    })
    .sort((a, b) => b.total - a.total);
  overall.forEach((o, i) => (o.place = i > 0 && overall[i - 1].total === o.total ? overall[i - 1].place : i + 1));
  return { n, cats, overall };
}

/** Shows 6 as "6" and 2.5 as "2.5". */
export const pts = (p: number) => (Number.isInteger(p) ? String(p) : p.toFixed(1));
