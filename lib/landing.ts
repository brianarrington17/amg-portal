import type { Me, getSession } from "@/lib/session";
import type { Store } from "@/lib/data";
import { todayET } from "@/lib/format";
import { DAILY, MONDAY, openedId, type CheckItem } from "@/lib/checklist";
import { countedHours, findFlags, median, neverClockedOut, realShifts, type DaypartRow, type DriveThruRow, type Flag, type JoltList, type JoltReading, type SalesRow, type ShiftRow } from "@/lib/flags";
import { matrixHours } from "@/lib/matrix";
import { holidayOn, mondayOf, plus } from "@/lib/projection-model";
import { getOutlook, type Outlook } from "@/lib/projection";

/** Everything a location's landing page shows, for one store or for the all-stores list. */

type Supa = Awaited<ReturnType<typeof getSession>>["supabase"];

export type Answer = { store_id: string; flag_key: string; flag_date: string; category: string; title: string; figures: string; reasons: string[]; note: string | null; answered_by: string | null; updated_at: string };
export type Check = CheckItem & { date: string; done: boolean; hint?: string; locked?: boolean; by?: (string | null)[] };
export type LaborDay = { date: string; used: number | null; usual: number | null; missing: boolean };
export type LaborWeek = { start: string; days: LaborDay[]; sales: number | null; matrix: number | null };

export type Landing = {
  store: Store;
  outlook: Outlook;
  flags: (Flag & { answer: Answer | null })[];
  wins: string[];
  daily: Check[];
  monday: Check[];
  /** On Mondays the Monday items count toward the day. */
  counted: Check[];
  labor: { thisWeek: LaborWeek; lastWeek: LaborWeek } | null;
  driveThruThrough: string | null;
  registerThrough: string | null;
  joltThrough: string | null;
  /** Some store numbers could not be read just now. */
  failed: boolean;
  /** 009_landing_page.sql has not been run yet, so ticks and answers can't be saved. */
  noTables: boolean;
};

/** Who can check items off and answer flags. The database enforces the same rule (012_admin_checks.sql). */
export const canRunStore = (me: Me) => me.role === "company_admin" || me.role === "general_manager" || me.role === "assistant_manager" || me.role === "multi_unit_leader";

/** A report older than this says nothing about today. */
const FRESH_DAYS = 4;

export const checkDate = (item: CheckItem, today: string) => (item.id.startsWith("mon_") ? mondayOf(today) : today);

type StoreData = { dayparts: DaypartRow[]; driveThru: DriveThruRow[]; sales: SalesRow[]; shifts: ShiftRow[]; joltLists: JoltList[]; joltReadings: JoltReading[]; failed: boolean };

async function loadStore(supabase: Supa, store: Store, today: string): Promise<StoreData> {
  const none = Promise.resolve({ data: [], error: null });
  const table = (name: string, columns: string, from: string, to = today) =>
    supabase.from(name).select(columns).eq("store_id", store.id).gte("business_date", from).lt("business_date", to);
  const pos = store.brand === "DQ";
  // Timecards run past the 1,000-row limit of one read, so they come in slices.
  const cuts = [-50, -34, -17, 0].map((d) => plus(today, d));
  const [dayparts, driveThru, sales, joltLists, joltReadings, ...shifts] = await Promise.all([
    store.has_drive_thru ? table("drive_thru_daypart", "store_id,business_date,daypart,start_time,cars,total_sec,window_sec,menu_sec", plus(today, -39)) : none,
    store.has_drive_thru ? table("drive_thru_daily", "store_id,business_date,cars,cars_over_goal,longest_sec", plus(today, -33)) : none,
    pos ? table("sales_daily", "store_id,business_date,net_sales,order_count,discounts,voids,refunds,no_sale_count", plus(today, -53)) : none,
    // Until 011_jolt.sql has been run these come back as errors, which just means no Jolt flags yet.
    table("jolt_lists", "store_id,business_date,list,kind,person,items,submitted,seconds", plus(today, -FRESH_DAYS)),
    table("jolt_readings", "store_id,business_date,list,item,person,reading,allowed,off_by", plus(today, -FRESH_DAYS - 1)),
    ...[0, 1, 2].map((i) => (pos ? table("timecard_shifts", "store_id,business_date,employee,job,time_in,time_out,total_hrs,ot_hrs", cuts[i], cuts[i + 1]) : none)),
  ]);
  const rows = <T,>(r: { data: unknown }) => (r.data ?? []) as T[];
  return {
    dayparts: rows<DaypartRow>(dayparts), driveThru: rows<DriveThruRow>(driveThru), sales: rows<SalesRow>(sales), shifts: shifts.flatMap((s) => rows<ShiftRow>(s)),
    joltLists: rows<JoltList>(joltLists), joltReadings: rows<JoltReading>(joltReadings),
    failed: [dayparts, driveThru, sales, ...shifts].some((r) => r.error),
  };
}

function newest(rows: { business_date: string }[], today: string) {
  const last = rows.reduce((a, r) => (r.business_date > a ? r.business_date : a), "");
  return last >= plus(today, -FRESH_DAYS) ? last : null;
}

/** Flags on their own, for checking an answer against what the manager was really shown. */
export async function storeFlags(supabase: Supa, store: Store) {
  const today = todayET();
  return flagsFrom(await loadStore(supabase, store, today), today);
}
function flagsFrom(d: StoreData, today: string) {
  const through = { driveThruThrough: newest(d.dayparts, today), registerThrough: newest(d.sales, today), joltThrough: newest(d.joltLists, today) };
  return { ...findFlags({ ...d, ...through }), ...through };
}

function laborWeek(storeId: string, d: StoreData, start: string, today: string, sales: number | null): LaborWeek {
  const byDay = Map.groupBy(d.shifts, (r) => r.business_date);
  const hours = (day: string) => { const rows = byDay.get(day); return rows ? countedHours(rows) : null; };
  const days = Array.from({ length: 7 }, (_, i) => plus(start, i)).map((date) => {
    const past = [1, 2, 3, 4, 5, 6].map((w) => plus(date, -7 * w)).filter((x) => !holidayOn(x)).map(hours).filter((h): h is number => !!h);
    return {
      date, used: date < today ? hours(date) : null, usual: past.length >= 3 ? median(past) : null,
      missing: realShifts(byDay.get(date) ?? []).some(neverClockedOut),
    };
  });
  return { start, days, sales, matrix: sales == null ? null : matrixHours(storeId, sales) };
}

export async function loadLanding(supabase: Supa, stores: Store[]): Promise<Landing[]> {
  const today = todayET(), yesterday = plus(today, -1), monday = mondayOf(today), ids = stores.map((s) => s.id);
  const [outlooks, data, checks, answers, cash] = await Promise.all([
    getOutlook(supabase, stores),
    Promise.all(stores.map((s) => loadStore(supabase, s, today))),
    supabase.from("daily_checks").select("store_id,check_date,item,done_by").in("store_id", ids).gte("check_date", monday),
    supabase.from("flag_answers").select("store_id,flag_key,flag_date,category,title,figures,reasons,note,answered_by,updated_at").in("store_id", ids).gte("flag_date", plus(today, -14)),
    supabase.from("cash_balance").select("store_id,entered_by,updated_by").in("store_id", ids).eq("business_date", yesterday),
  ]);
  const ticks = new Map((checks.data ?? []).map((c) => [`${c.store_id} ${c.check_date} ${c.item}`, c.done_by as string]));
  const balanced = new Map((cash.data ?? []).map((c) => [c.store_id as string, (c.updated_by ?? c.entered_by) as string | null]));

  return stores.map((store, i) => {
    const d = data[i], outlook = outlooks[i];
    const { flags: found, wins, driveThruThrough, registerThrough, joltThrough } = flagsFrom(d, today);
    const flags = found.map((f) => ({ ...f, answer: ((answers.data ?? []) as Answer[]).find((a) => a.store_id === store.id && a.flag_key === f.key && a.flag_date === f.date) ?? null }));
    const open = flags.filter((f) => !f.answer).length;
    const closedYesterday = d.sales.some((r) => r.business_date === yesterday && Number(r.net_sales) === 0);

    const toCheck = (item: CheckItem): Check => {
      const date = checkDate(item, today);
      if (item.auto === "cash") {
        return closedYesterday ? { ...item, date, done: true, title: "No cash to balance", hint: "Closed yesterday." } : { ...item, date, done: balanced.has(store.id), by: [balanced.get(store.id) ?? null] };
      }
      if (item.auto === "flags") {
        return open
          ? { ...item, date, done: false, title: `Answer ${open === 1 ? "1 flag" : `${open} flags`} below`, hint: "Checks itself off once each one has an answer." }
          : { ...item, date, done: true, by: flags.map((f) => f.answer!.answered_by), title: flags.length ? "All flags answered" : "No flags to answer today" };
      }
      const done = ticks.has(`${store.id} ${date} ${item.id}`);
      return { ...item, date, done, by: [ticks.get(`${store.id} ${date} ${item.id}`) ?? null], locked: !!item.openFirst && !done && !ticks.has(`${store.id} ${date} ${openedId(item.id)}`) };
    };
    const daily = DAILY[store.brand].map(toCheck), mondayItems = MONDAY[store.brand].map(toCheck);

    const lastStart = plus(monday, -7);
    const lastSales = d.sales.filter((r) => r.business_date >= lastStart && r.business_date < monday);
    return {
      store, outlook, flags, wins, daily, monday: mondayItems, counted: today === monday ? [...daily, ...mondayItems] : daily,
      labor: store.brand === "DQ" ? {
        thisWeek: laborWeek(store.id, d, monday, today, outlook.projectedWeek),
        lastWeek: laborWeek(store.id, d, lastStart, today, lastSales.length === 7 ? lastSales.reduce((a, r) => a + Number(r.net_sales), 0) : null),
      } : null,
      driveThruThrough, registerThrough, joltThrough, failed: d.failed, noTables: !!(checks.error || answers.error),
    };
  });
}

/** The last 4 weeks of answers for one store, newest first. */
export async function loadHistory(supabase: Supa, store: Store): Promise<Answer[]> {
  const { data } = await supabase
    .from("flag_answers").select("store_id,flag_key,flag_date,category,title,figures,reasons,note,answered_by,updated_at")
    .eq("store_id", store.id).gte("flag_date", plus(todayET(), -28)).order("flag_date", { ascending: false }).limit(60);
  return (data ?? []) as Answer[];
}

/** Names this login is allowed to see. */
export async function loadNames(supabase: Supa, ids: (string | null)[]) {
  const uniq = [...new Set(ids.filter((x): x is string => !!x))];
  if (!uniq.length) return new Map<string, string>();
  const { data } = await supabase.from("profiles").select("id,full_name,email").in("id", uniq);
  return new Map((data ?? []).map((p) => [p.id as string, (p.full_name as string | null) || (p.email as string)]));
}
