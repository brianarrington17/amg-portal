import { mss, money, niceDate } from "@/lib/format";
import { holidayOn, mondayOf, plus, weekday } from "@/lib/projection-model";

/**
 * What a manager should look at today. Rules only, no database calls.
 * Every limit is in LIMITS so it can be tuned in one place.
 */

export const LIMITS = {
  /** A part of the day, 7 days against the 28 before: slower by both of these, with enough cars to matter. */
  speed: { sec: 15, share: 0.08, minCars: 70, minDays: 10 },
  /** Cars over the 6-minute goal in one day: at least this many, and this many times the usual. */
  waits: { cars: 20, times: 1.8 },
  /** 7-day sales against the middle of the same weekdays over 6 weeks. */
  sales: { under: 0.07, over: 0.05 },
  overtime: { hours: 12, times: 1.25 },
  /** Hours by the end of Wed, Thu, Fri and Sat that put someone on pace to pass 40. */
  pace: { 2: 28, 3: 33, 4: 35, 5: 37 } as Record<number, number>,
  /** One day's register activity against 28 days: standard deviations above normal, and a floor. */
  register: { sd: 2.5 },
  /** A Jolt list done faster than either of these looks rubber stamped. Short or barely started lists don't count. */
  jolt: { seconds: 120, secondsPerItem: 5, minItems: 10 },
};

export type DaypartRow = { store_id: string; business_date: string; daypart: string; start_time: string; cars: number; total_sec: number | null; window_sec: number | null; menu_sec: number | null };
export type DriveThruRow = { store_id: string; business_date: string; cars: number; cars_over_goal: number | null; longest_sec: number | null };
export type SalesRow = { store_id: string; business_date: string; net_sales: number; order_count: number | null; discounts: number | null; voids: number | null; refunds: number | null; no_sale_count: number | null };
export type ShiftRow = { store_id: string; business_date: string; employee: string; job: string; time_in: string | null; time_out: string | null; total_hrs: number | null; ot_hrs: number | null };

export type JoltList = { store_id: string; business_date: string; list: string; kind: "temperature" | "inspection"; person: string | null; items: number; submitted: boolean; seconds: number | null };
export type JoltReading = { store_id: string; business_date: string; list: string; item: string; person: string | null; reading: number; allowed: string | null; off_by: number | null };

export type FlagInput = {
  dayparts: DaypartRow[];
  driveThru: DriveThruRow[];
  sales: SalesRow[];
  shifts: ShiftRow[];
  joltLists: JoltList[];
  joltReadings: JoltReading[];
  /** Newest day on file from each source; null when there is nothing recent enough to judge. */
  driveThruThrough: string | null;
  registerThrough: string | null;
  joltThrough: string | null;
};

export type Flag = {
  key: string;
  /** With key, says which answer belongs to this flag. */
  date: string;
  category: string;
  title: string;
  sub: string;
  figure: string;
  usual: string;
  heading: string;
  bars?: { label: string; value: number; usual: number; text: string; bad: boolean }[];
  list?: { name: string; detail: string; value: string }[];
  explain: string;
  href?: string;
  linkLabel?: string;
  ask: string;
  reasons: string[];
  weight: number;
};

const n = (v: number | string | null | undefined) => Number(v ?? 0);
const mean = (v: number[]) => v.reduce((a, x) => a + x, 0) / v.length;
const sum = (v: number[]) => v.reduce((a, x) => a + x, 0);
export function median(v: number[]) {
  const s = [...v].sort((a, b) => a - b), m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}
const dayName = (d: string) => niceDate(d, { weekday: "long" });
const short = (d: string) => niceDate(d, { weekday: "short", month: "numeric", day: "numeric" });
const pct = (x: number) => `${Math.round(Math.abs(x) * 100)}%`;
const part = (s: string) => s.replace(" Red Zone", "");
const plural = (c: number, one: string, many = one + "s") => `${c} ${c === 1 ? one : many}`;
const minutes = (t: string) => { const [h, m] = t.split(":").map(Number); return h * 60 + m; };
const clock = (t: string) => { const [h, m] = t.split(":").map(Number); return `${h % 12 || 12}${m ? ":" + String(m).padStart(2, "0") : ""} ${h < 12 ? "AM" : "PM"}`; };
/** "SMITH, JO ANN" -> "Jo S." */
function person(employee: string) {
  const [last, first = ""] = employee.split(",").map((x) => x.trim());
  const cap = (x: string) => x.charAt(0).toUpperCase() + x.slice(1).toLowerCase();
  const f = first.split(" ")[0];
  return f ? `${cap(f)} ${last.charAt(0).toUpperCase()}.` : cap(last);
}

/** Real people's shifts. "DT, " is the shared drive-thru login, and rows without a clock-in are hour adjustments. */
export const realShifts = (rows: ShiftRow[]) => rows.filter((r) => !r.employee.startsWith("DT,") && r.time_in && /^[A-Z]/.test(r.job));
/** Still clocked in when PAR closed the day at 2:00 AM. An earlier end usually means a closer was still working. */
export const neverClockedOut = (r: ShiftRow) =>
  r.time_out == null && r.time_in != null && Math.abs(minutes(r.time_in) + Math.round(n(r.total_hrs) * 60) - 26 * 60) <= 2;
/** Hours worked that can be trusted: leaves out missed clock-outs and anything over 16 hours. */
export const countedHours = (rows: ShiftRow[]) => sum(realShifts(rows).filter((r) => !neverClockedOut(r) && n(r.total_hrs) <= 16).map((r) => n(r.total_hrs)));

function groupBy<T>(rows: T[], key: (r: T) => string) {
  const m = new Map<string, T[]>();
  for (const r of rows) { const k = key(r); const l = m.get(k); if (l) l.push(r); else m.set(k, [r]); }
  return m;
}
const weighted = (rows: DaypartRow[], k: "total_sec" | "window_sec" | "menu_sec") => sum(rows.map((r) => n(r[k]) * r.cars)) / sum(rows.map((r) => r.cars));

export function findFlags(input: FlagInput): { flags: Flag[]; wins: string[] } {
  const flags: Flag[] = [], wins: string[] = [];
  if (input.driveThruThrough) driveThru(input, input.driveThruThrough, flags, wins);
  if (input.registerThrough) {
    sales(input, input.registerThrough, flags, wins);
    timecards(input, input.registerThrough, flags, wins);
    register(input, input.registerThrough, flags);
  }
  if (input.joltThrough) jolt(input, input.joltThrough, flags, wins);
  return { flags: flags.sort((a, b) => b.weight - a.weight), wins };
}

function driveThru({ dayparts, driveThru: daily }: FlagInput, last: string, flags: Flag[], wins: string[]) {
  const rows = dayparts.filter((r) => r.total_sec && r.cars && r.business_date <= last && r.business_date > plus(last, -35));
  const from = plus(last, -6);
  const L = LIMITS.speed;
  const parts = [...groupBy(rows, (r) => r.daypart)].flatMap(([name, all]) => {
    const cur = all.filter((r) => r.business_date >= from), old = all.filter((r) => r.business_date < from);
    const cars = sum(cur.map((r) => r.cars));
    if (cars < L.minCars || old.length < L.minDays) return [];
    const t = weighted(cur, "total_sec"), u = weighted(old, "total_sec");
    return [{ name, start: cur[0].start_time, cars, perDay: Math.round(cars / cur.length), t, u, window: weighted(cur, "window_sec") - weighted(old, "window_sec"), menu: weighted(cur, "menu_sec") - weighted(old, "menu_sec") }];
  }).sort((a, b) => a.start.localeCompare(b.start));
  const slow = parts.filter((p) => p.t - p.u >= L.sec && p.t / p.u >= 1 + L.share);
  const fast = parts.filter((p) => p.u - p.t >= L.sec && p.t / p.u <= 1 - L.share);
  if (slow.length) {
    const w = slow.reduce((a, b) => ((b.t - b.u) * b.cars > (a.t - a.u) * a.cars ? b : a));
    const added = w.t - w.u;
    const top = ([[w.window, "at the pickup window"], [w.menu, "at the menu board"], [added - w.window - w.menu, "between ordering and the window"]] as [number, string][]).reduce((a, b) => (b[0] > a[0] ? b : a));
    flags.push({
      key: "speed", date: mondayOf(last), category: "Drive-thru", weight: (w.t / w.u - 1) * 4,
      title: `${part(w.name)} is running ${Math.round(added)} seconds slower`, sub: `Last 7 days against the 4 weeks before, about ${plural(w.perDay, "car")} a day.`,
      figure: mss(w.t), usual: `usually ${mss(w.u)}`, heading: "Average total time by part of day",
      bars: parts.map((p) => ({ label: p.name, value: p.t, usual: p.u, text: mss(p.t), bad: p.t - p.u >= L.sec })),
      explain: `The biggest part of the added time, ${Math.min(Math.round(top[0]), Math.round(added))} of ${Math.round(added)} seconds, is ${top[1]}.`,
      href: "/daypart", linkLabel: "Open Daypart Data", ask: "What happened?", reasons: ["Short staffed", "New people on headset", "Equipment problem", "Big orders"],
    });
  } else if (fast.length) {
    const w = fast.reduce((a, b) => ((b.u - b.t) * b.cars > (a.u - a.t) * a.cars ? b : a));
    wins.push(fast.length === 1
      ? `${part(w.name)} drive-thru is faster than usual this week, ${mss(w.t)} against ${mss(w.u)}.`
      : `Drive-thru is faster than usual in ${fast.length} of ${parts.length} parts of the day this week. ${part(w.name)} improved the most, from ${mss(w.u)} to ${mss(w.t)}.`);
  }

  const day = daily.find((r) => r.business_date === last);
  const before = daily.filter((r) => r.business_date < last && r.business_date >= plus(last, -28));
  if (!day || !day.cars || before.length < 10) return;
  const over = n(day.cars_over_goal), usual = mean(before.map((r) => n(r.cars_over_goal)));
  if (over < LIMITS.waits.cars || over < LIMITS.waits.times * usual) return;
  const detail = rows.filter((r) => r.business_date === last && r.cars >= 5).sort((a, b) => a.start_time.localeCompare(b.start_time)).flatMap((r) => {
    const old = rows.filter((x) => x.daypart === r.daypart && x.business_date < last && x.business_date >= plus(last, -28));
    return old.length ? [{ name: r.daypart, t: n(r.total_sec), u: weighted(old, "total_sec") }] : [];
  });
  const worst = detail.length ? detail.reduce((a, b) => (b.t - b.u > a.t - a.u ? b : a)) : null;
  flags.push({
    key: "waits", date: last, category: "Drive-thru", weight: Math.min(1.5, over / Math.max(usual, 1) / 4 + (over / day.cars) * 3),
    title: `${over} cars waited over 6 minutes ${dayName(last)}`, sub: `That is ${pct(over / day.cars)} of the day's ${day.cars} cars.`,
    figure: String(over), usual: `usually ${Math.round(usual)}`, heading: `${dayName(last)}'s average total time by part of day`,
    bars: detail.map((p) => ({ label: p.name, value: p.t, usual: p.u, text: mss(p.t), bad: p.t - p.u >= L.sec })),
    explain: [worst && worst.t > worst.u ? `${worst.name} was furthest off, at ${mss(worst.t)} against a usual ${mss(worst.u)}.` : "", day.longest_sec ? `The longest single car took ${mss(day.longest_sec)}.` : ""].filter(Boolean).join(" "),
    href: `/daypart?date=${last}`, linkLabel: "Open Daypart Data", ask: "What happened?", reasons: ["Short staffed", "Equipment problem", "Register or headset down", "Big orders"],
  });
}

function sales({ sales: rows }: FlagInput, last: string, flags: Flag[], wins: string[]) {
  const by = new Map(rows.map((r) => [r.business_date, r]));
  const usual = (d: string, k: "net_sales" | "order_count") => {
    const v = [1, 2, 3, 4, 5, 6].map((w) => plus(d, -7 * w)).filter((x) => !holidayOn(x)).map((x) => n(by.get(x)?.[k])).filter((x) => x > 0);
    return v.length >= 3 ? median(v) : null;
  };
  // Holidays are never a normal week, so they are left out of both sides.
  const days = Array.from({ length: 7 }, (_, i) => plus(last, i - 6)).filter((d) => !holidayOn(d))
    .map((d) => ({ d, v: n(by.get(d)?.net_sales), u: usual(d, "net_sales"), o: n(by.get(d)?.order_count), uo: usual(d, "order_count") }));
  if (days.length < 4 || days.some((x) => !x.v || !x.u || !x.o || !x.uo)) return;
  const v = sum(days.map((x) => x.v)), u = sum(days.map((x) => x.u!)), o = sum(days.map((x) => x.o)), uo = sum(days.map((x) => x.uo!));
  const change = v / u - 1;
  const span = days.length === 7 ? "Last 7 days" : `Last 7 days without the ${days.length === 6 ? "holiday" : "holidays"},`;
  if (change >= LIMITS.sales.over) wins.push(`Sales over the last ${days.length} normal days are ${pct(change)} over your usual week.`.replace("7 normal days", "7 days"));
  if (change > -LIMITS.sales.under) return;
  const orders = o / uo - 1, ticket = v / o / (u / uo) - 1;
  flags.push({
    key: "sales", date: mondayOf(last), category: "Sales", weight: Math.abs(change) * 8,
    title: `Sales are ${pct(change)} under your usual week`, sub: `${span} against the same weekdays over the 6 weeks before.`,
    figure: money(v), usual: `usually ${money(u)}`, heading: "Net sales by day",
    bars: days.map((x) => ({ label: short(x.d), value: x.v, usual: x.u!, text: money(x.v), bad: x.v < 0.9 * x.u! })),
    explain: `Order count is ${orders < 0 ? "down" : "up"} ${pct(orders)} and the average order is ${ticket < 0 ? "down" : "up"} ${pct(ticket)}, so this is mostly ${orders < ticket ? "fewer" : "smaller"} orders.`,
    href: `/sales?date=${last}`, linkLabel: "Open Daily Net Sales", ask: "What happened?", reasons: ["Weather", "Closed early", "Short staffed", "Something nearby changed"],
  });
}

function timecards({ shifts }: FlagInput, last: string, flags: Flag[], wins: string[]) {
  const real = realShifts(shifts);
  const open = real.filter((r) => neverClockedOut(r) && r.business_date <= last && r.business_date > plus(last, -7)).sort((a, b) => a.business_date.localeCompare(b.business_date));
  if (open.length) {
    flags.push({
      // Dated by the newest one, so a new missed clock-out asks again.
      key: "clock", date: open[open.length - 1].business_date, category: "Timecards", weight: 0.6 + 0.15 * open.length,
      title: `${plural(open.length, "shift")} never clocked out`, sub: "Still open when the register closed the day at 2 AM, so the recorded hours are likely wrong.",
      figure: String(open.length), usual: "in the last 7 days", heading: "Shifts to correct",
      list: open.map((r) => ({ name: `${person(r.employee)}, ${r.job.replace("-Hrly", "")}`, detail: `${short(r.business_date)}, in at ${clock(r.time_in!)}`, value: `${n(r.total_hrs).toFixed(1)} h recorded` })),
      explain: "Check the real end time with each person, then make sure payroll has the right hours.",
      ask: "Where does this stand?", reasons: ["All corrected", "Working on it", "Need help fixing it"],
    });
  }

  // Overtime weeks run Monday to Sunday: a heads-up Wed to Sat, then a look back at the finished week.
  const week = (mon: string, through: string) => {
    const people = new Map<string, { hours: number; ot: number }>();
    for (const r of real) {
      if (r.business_date < mon || r.business_date > through || neverClockedOut(r) || n(r.total_hrs) > 16 || r.job.endsWith("Sal")) continue;
      const p = people.get(r.employee) ?? { hours: 0, ot: 0 };
      p.hours += n(r.total_hrs); p.ot += n(r.ot_hrs);
      people.set(r.employee, p);
    }
    return [...people].map(([employee, p]) => ({ employee, ...p }));
  };
  const at = (weekday(last) + 6) % 7, mon = mondayOf(last);
  if (LIMITS.pace[at]) {
    const close = week(mon, last).filter((p) => p.hours >= LIMITS.pace[at]).sort((a, b) => b.hours - a.hours);
    if (close.length) {
      flags.push({
        key: "overtime_watch", date: mon, category: "Labor", weight: 0.5 + 0.12 * close.length,
        title: `${close.length === 1 ? "1 person is" : `${close.length} people are`} near or over 40 hours`, sub: `Hours worked Monday through ${dayName(last)}. There is still time to adjust.`,
        figure: String(close.length), usual: "to watch", heading: "Hours so far this week",
        list: close.slice(0, 8).map((p) => ({ name: person(p.employee), detail: p.hours >= 40 ? "Already over 40" : `${(40 - p.hours).toFixed(1)} h left before 40`, value: `${p.hours.toFixed(1)} h` })),
        explain: "Overtime starts after 40 hours, Monday to Sunday.", ask: "What is the plan?", reasons: ["Will adjust the schedule", "Covering call-outs", "Open position", "Planned it"],
      });
    }
    return;
  }
  const start = at === 6 ? mon : plus(mon, -7);
  const people = week(start, plus(start, 6)), total = sum(people.map((p) => p.ot));
  const usual = mean([1, 2, 3, 4].map((w) => sum(week(plus(start, -7 * w), plus(start, 6 - 7 * w)).map((p) => p.ot))));
  if (total >= LIMITS.overtime.hours && total >= LIMITS.overtime.times * usual) {
    flags.push({
      key: "overtime", date: start, category: "Labor", weight: 0.5 + Math.min(0.6, (total / Math.max(usual, 1) - 1) / 2),
      title: `Overtime ran ${Math.round(total)} hours last week`, sub: `The 4 weeks before averaged ${Math.round(usual)} hours.`,
      figure: `${Math.round(total)} h`, usual: `usually ${Math.round(usual)} h`, heading: `Who had overtime, week of ${niceDate(start, { month: "numeric", day: "numeric" })}`,
      list: people.filter((p) => p.ot >= 0.5).sort((a, b) => b.ot - a.ot).slice(0, 8).map((p) => ({ name: person(p.employee), detail: `${Math.round(p.hours)} hours worked`, value: `${p.ot.toFixed(1)} h overtime` })),
      explain: "From Thursday on, this turns into a heads-up on who is close to 40 hours.", ask: "What happened?", reasons: ["Covering call-outs", "Open position", "Planned it", "Will adjust this week"],
    });
  } else if (usual >= 15 && total <= 0.75 * usual) {
    wins.push(`Overtime dropped to ${Math.round(total)} hours last week. The 4 weeks before averaged ${Math.round(usual)}.`);
  }
}

const REGISTER = [
  { key: "discounts", floor: 75, title: (v: string, d: string) => `${v} in discounts ${d}`, dollars: true },
  { key: "voids", floor: 40, title: (v: string, d: string) => `${v} in voids ${d}`, dollars: true },
  { key: "refunds", floor: 40, title: (v: string, d: string) => `${v} in refunds ${d}`, dollars: true },
  { key: "no_sale_count", floor: 12, title: (v: string, d: string) => `Drawer opened ${v} times with no sale ${d}`, dollars: false },
] as const;

function register({ sales: rows }: FlagInput, last: string, flags: Flag[]) {
  const by = new Map(rows.map((r) => [r.business_date, r]));
  for (const r of REGISTER) {
    const value = by.get(last)?.[r.key];
    const past = Array.from({ length: 28 }, (_, i) => by.get(plus(last, -1 - i))?.[r.key]).filter((x) => x != null).map(Number);
    if (value == null || past.length < 20) continue;
    const v = Number(value), avg = mean(past), sd = Math.sqrt(mean(past.map((x) => (x - avg) ** 2)));
    if (v <= avg + LIMITS.register.sd * sd || v - avg < r.floor) continue;
    const show = (x: number) => (r.dollars ? money(x) : String(Math.round(x)));
    flags.push({
      key: r.key, date: last, category: "Register", weight: 0.5 + Math.min(0.7, (v - avg) / (sd || 1) / 8),
      title: r.title(show(v), dayName(last)), sub: "Well above a normal day at your store.", figure: show(v), usual: `usually ${show(avg)}`, heading: "Last 7 days",
      bars: Array.from({ length: 7 }, (_, i) => plus(last, i - 6)).filter((d) => by.has(d)).map((d) => { const x = n(by.get(d)?.[r.key]); return { label: short(d), value: x, usual: avg, text: show(x), bad: d === last }; }),
      explain: "Worth a quick look at who was on the register and why.", ...(r.key === "discounts" ? { href: `/cash?date=${last}`, linkLabel: "See discounts on Cash Balancing" } : {}),
      ask: "What happened?", reasons: ["Large order corrected", "Promotion or event", "Training", "Looking into it"],
    });
  }
}

const JOLT = { href: "https://app.joltup.com", linkLabel: "Open Jolt" };
const isTemps = (l: JoltList) => l.kind === "temperature";
/** "Drive-Thru Reach-In Cooler - 32-40°F" -> "Drive-Thru Reach-In Cooler" */
const itemName = (s: string) => s.split(/ - |\s+[<>≤≥]/)[0];

/** Temperature logs and inspections from Jolt: were they done, were they in range, and were they rushed. */
function jolt({ joltLists, joltReadings, sales: register }: FlagInput, last: string, flags: Flag[], wins: string[]) {
  const lists = joltLists.filter((l) => l.business_date === last), temps = lists.filter(isTemps);
  const closed = lists.every((l) => !l.items) && (!!holidayOn(last)?.closed || register.some((r) => r.business_date === last && n(r.net_sales) === 0));
  if (closed) return;
  const day = dayName(last);

  const missed = lists.filter((l) => !l.submitted).sort((a, b) => Number(isTemps(b)) - Number(isTemps(a)));
  if (missed.length) {
    const t = missed.filter(isTemps).length, i = missed.length - t;
    flags.push({
      key: "jolt_missed", date: last, category: "Jolt lists", weight: 0.6 + 0.2 * t + 0.1 * i,
      title: `${[t && plural(t, "temperature log"), i && plural(i, "inspection")].filter(Boolean).join(" and ")} not finished ${day}`,
      sub: `${lists.length - missed.length} of ${lists.length} temperature logs and inspections were submitted in Jolt.`,
      figure: String(missed.length), usual: `of ${lists.length} lists`, heading: "Lists that were not submitted",
      list: missed.map((l) => ({ name: l.list, detail: l.items ? `${l.items} items answered${l.person ? ` by ${l.person}` : ""}, never submitted` : "Not started", value: l.items ? "Partly done" : "Missed" })),
      explain: "A list only counts once someone taps submit in Jolt.", ...JOLT, ask: "What happened?", reasons: ["Short staffed", "Forgot to submit it", "Tablet problem", "Will follow up with the shift lead"],
    });
  }

  const before = new Set(joltReadings.filter((r) => r.business_date === plus(last, -1)).map((r) => r.item));
  const off = joltReadings.filter((r) => r.business_date === last).sort((a, b) => Number(before.has(b.item)) - Number(before.has(a.item)) || n(b.off_by) - n(a.off_by));
  if (off.length) {
    const again = new Set(off.filter((r) => before.has(r.item)).map((r) => r.item)).size;
    flags.push({
      key: "jolt_range", date: last, category: "Temperatures", weight: 0.8 + Math.min(0.5, off.length * 0.05) + (again ? 0.4 : 0),
      title: `${plural(off.length, "temperature")} out of range ${day}`, sub: again ? `${plural(again, "item was", "items were")} also out of range the day before.` : "Outside the range set in Jolt.",
      figure: String(off.length), usual: "out of range", heading: "Readings to check",
      list: off.map((r) => ({
        name: itemName(r.item), detail: [r.allowed && (r.allowed.startsWith("target") ? r.allowed : `should be ${r.allowed}`), r.person, before.has(r.item) && "also the day before"].filter(Boolean).join(", ") || "Marked red in Jolt",
        value: `${n(r.reading)}°F`,
      })),
      explain: "Hot food above its range and readings of 0° (not in use) are left out.", ...JOLT, ask: "What was done about it?", reasons: ["Rechecked, now in range", "Food thrown out", "Repair called in", "Entered wrong"],
    });
  }

  const L = LIMITS.jolt;
  const fast = lists.filter((l) => l.seconds != null && l.items >= L.minItems && (l.seconds < L.seconds || l.seconds < L.secondsPerItem * l.items)).sort((a, b) => a.seconds! / a.items - b.seconds! / b.items);
  if (fast.length) {
    flags.push({
      key: "jolt_speed", date: last, category: "Jolt lists", weight: 0.75 + 0.1 * fast.length,
      title: `${plural(fast.length, "list was", "lists were")} filled in very fast ${day}`, sub: "Fast enough that the checks may not have been done.",
      figure: mss(Math.min(...fast.map((l) => l.seconds!))), usual: "fastest", heading: "Time from the first item to the last",
      list: fast.map((l) => ({ name: l.list, detail: `${l.person ? `${l.person}, ` : ""}${l.items} items, ${(l.seconds! / l.items).toFixed(1)} seconds each`, value: mss(l.seconds) })),
      explain: `Flags anything under ${L.seconds / 60} minutes, or under ${L.secondsPerItem} seconds an item. Someone may have written readings down first and typed them in later, so ask before assuming.`,
      ...JOLT, ask: "What did you find out?", reasons: ["Written down first, typed in later", "Talked with them", "Will watch the next one"],
    });
  }
  if (temps.length && !off.length && temps.every((l) => l.submitted)) wins.push(`Every temperature log was done ${day}, with nothing out of range.`);
}
