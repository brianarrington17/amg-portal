import Link from "next/link";
import { getSession } from "@/lib/session";
import { aggregate, type Entry, type Goal, type Store } from "@/lib/data";
import { addDays, int, isYmd, mss, money, niceDate, todayET } from "@/lib/format";
import { BRAND_NAME, THEME_OF, themeFor } from "@/lib/theme";
import { Nav } from "./nav";
import { StoreBand } from "./store-band";

const DEFAULT_GOAL = { total_sec: 240, window_sec: 60, menu_sec: 45 };

export default async function Board({ searchParams }: PageProps<"/">) {
  const { supabase, me, stores } = await getSession();
  const sp = await searchParams;
  const today = todayET();
  const day = isYmd(sp.date) && sp.date <= today ? sp.date : today;
  const from = addDays(day, -13);
  const prev = addDays(day, -7);

  const [{ data: entryRows }, { data: goalRows }, leaders] = await Promise.all([
    supabase
      .from("drive_thru_daily")
      .select("store_id,business_date,cars,total_sec,window_sec,menu_sec,cars_over_goal,dt_sales,notes,entered_by,updated_at")
      .gte("business_date", from)
      .lte("business_date", day),
    supabase.from("speed_goals").select("brand,total_sec,window_sec,menu_sec"),
    me.role === "company_admin" ? loadLeaders(supabase) : Promise.resolve([]),
  ]);

  const entries = (entryRows ?? []) as Entry[];
  const goals = new Map(((goalRows ?? []) as Goal[]).map((g) => [g.brand, g]));
  const goalFor = (s: Store) => goals.get(s.brand as Goal["brand"]) ?? DEFAULT_GOAL;
  const byKey = new Map(entries.map((e) => [`${e.store_id}_${e.business_date}`, e]));

  const leaderId = typeof sp.leader === "string" ? sp.leader : "all";
  const leader = leaders.find((l) => l.id === leaderId);
  const dtStores = stores.filter((s) => s.has_drive_thru && (!leader || leader.stores.includes(s.id)));
  const ids = new Set(dtStores.map((s) => s.id));

  const todays = dtStores.map((s) => ({ s, e: byKey.get(`${s.id}_${day}`) }));
  const got = todays.flatMap((r) => (r.e ? [r.e] : []));
  const a = aggregate(got);
  const p = aggregate(dtStores.flatMap((s) => byKey.get(`${s.id}_${prev}`) ?? []));
  // Company goal shown is the car-weighted goal of the stores that reported.
  const gTotal = got.length
    ? got.reduce((x, e) => x + goalFor(dtStores.find((s) => s.id === e.store_id)!).total_sec * e.cars, 0) / Math.max(1, a.cars)
    : DEFAULT_GOAL.total_sec;

  const names = await loadNames(supabase, got.map((e) => e.entered_by).filter(Boolean) as string[]);

  const trendStore = typeof sp.store === "string" && ids.has(sp.store) ? sp.store : "all";
  const days = Array.from({ length: 14 }, (_, i) => addDays(day, i - 13));
  const pts = days.map((d) => {
    const list = dtStores.filter((s) => trendStore === "all" || s.id === trendStore).flatMap((s) => byKey.get(`${s.id}_${d}`) ?? []);
    return { d, a: list.length ? aggregate(list) : null };
  });
  const trendGoal = trendStore === "all" ? gTotal : goalFor(dtStores.find((s) => s.id === trendStore)!).total_sec;
  const max = Math.max(trendGoal * 1.4, ...pts.map((x) => x.a?.total ?? 0));

  const cls = (v: number | null, g: number) => (v == null ? "" : v <= g ? "ok" : "no");
  const change = (cur: number | null, old: number | null, lowerBetter: boolean, fmt: (n: number) => string) => {
    if (cur == null || old == null || !old) return <span className="chg">vs last week: –</span>;
    const d = cur - old;
    const good = lowerBetter ? d <= 0 : d >= 0;
    return <span className={`chg ${good ? "ok" : "no"}`}>{d >= 0 ? "+" : "−"}{fmt(Math.abs(d))} vs last {niceDate(prev, { weekday: "short" })}</span>;
  };
  // One brand on screen (e.g. a GM's own store) wears that brand's theme; mixed brands stay AMG.
  const theme = themeFor(dtStores);
  const one = dtStores.length === 1 ? dtStores[0] : undefined;
  const chip = (s: Store) => (theme === "amg" ? <i className="dot" data-theme={THEME_OF[s.brand]} aria-hidden="true" /> : null);
  // Arrow links keep the leader and store picks while moving one day.
  const dayHref = (d: string) => {
    const q = new URLSearchParams({ date: d });
    if (leaderId !== "all") q.set("leader", leaderId);
    if (trendStore !== "all") q.set("store", trendStore);
    return `/?${q}`;
  };
  const title = leader ? `${leader.name}'s stores` : me.role === "company_admin" ? "All stores" : "Your stores";

  return (
    <div className="page" data-theme={theme}>
      <Nav me={me} active="board" />
      <main className="wrap">
        {theme !== "amg" && (
          <StoreBand
            brand={dtStores[0].brand}
            title={one ? one.name : `${BRAND_NAME[dtStores[0].brand]} stores`}
            sub={one ? one.location : `${dtStores.length} locations`}
          />
        )}
        <form className="filters" method="get">
          <h1>{title} · {niceDate(day)}</h1>
          <div className="row">
            {leaders.length > 0 && (
              <label>Leader
                <select name="leader" defaultValue={leaderId}>
                  <option value="all">All stores</option>
                  {leaders.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
                </select>
              </label>
            )}
            <div className="day-step">
              <Link className="step" href={dayHref(addDays(day, -1))} aria-label={`Previous day, ${niceDate(addDays(day, -1))}`}>‹</Link>
              <label>Day<input type="date" name="date" defaultValue={day} max={today} /></label>
              {day < today ? (
                <Link className="step" href={dayHref(addDays(day, 1))} aria-label={`Next day, ${niceDate(addDays(day, 1))}`}>›</Link>
              ) : (
                <span className="step off" aria-hidden="true">›</span>
              )}
            </div>
            <input type="hidden" name="store" value={trendStore} />
            <button>Show</button>
          </div>
        </form>

        {dtStores.length === 0 ? (
          <p className="card">No drive-thru stores are assigned to your login yet. Ask the Support Center to add your store.</p>
        ) : (
          <>
            <div className="kpis">
              <div className="kpi"><span>Drive-thru cars</span><div className="big">{got.length ? int(a.cars) : "–"}</div>{change(got.length ? a.cars : null, p.cars || null, false, int)}</div>
              <div className="kpi"><span>Avg total time</span><div className={`big ${cls(a.total, gTotal)}`}>{mss(a.total)}</div>{change(a.total, p.total, true, mss)}</div>
              <div className="kpi"><span>Drive-thru sales</span><div className="big">{money(a.sales)}</div>{change(a.sales, p.sales, false, money)}</div>
              <div className="kpi"><span>Stores reported</span><div className="big">{got.length} of {dtStores.length}</div>
                <span className={`chg ${got.length < dtStores.length ? "miss" : "ok"}`}>{got.length < dtStores.length ? `${dtStores.length - got.length} missing` : "all in"}</span></div>
            </div>

            <div className="scroll">
              <table className="stack">
                <thead><tr><th>Store</th><th>Cars</th><th>Total time</th><th>Window</th><th>Menu board</th><th>Over goal</th><th>DT sales</th><th>Avg ticket</th></tr></thead>
                <tbody>
                  {todays.map(({ s, e }) => {
                    const g = goalFor(s);
                    return e ? (
                      <tr key={s.id}>
                        <td><Link href={`/entry?store=${s.id}&date=${day}`}>{chip(s)}{s.name}</Link><span className="loc">{s.location}{e.entered_by && names.get(e.entered_by) ? ` · by ${names.get(e.entered_by)}` : ""}</span></td>
                        <td>{int(e.cars)}</td>
                        <td className={cls(e.total_sec, g.total_sec)}>{mss(e.total_sec)}</td>
                        <td className={cls(e.window_sec, g.window_sec)}>{mss(e.window_sec)}</td>
                        <td className={cls(e.menu_sec, g.menu_sec)}>{mss(e.menu_sec)}</td>
                        <td>{e.cars_over_goal != null && e.cars ? `${int(e.cars_over_goal)} (${Math.round((e.cars_over_goal / e.cars) * 100)}%)` : "–"}</td>
                        <td>{money(e.dt_sales)}</td>
                        <td>{e.dt_sales != null && e.cars ? "$" + (Number(e.dt_sales) / e.cars).toFixed(2) : "–"}</td>
                      </tr>
                    ) : (
                      <tr key={s.id}>
                        <td>{chip(s)}{s.name}<span className="loc">{s.location}</span></td>
                        <td className="miss"><Link href={`/entry?store=${s.id}&date=${day}`}>Not logged</Link></td>
                        <td></td><td></td><td></td><td></td><td></td><td></td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr>
                    <td>Total</td><td>{got.length ? int(a.cars) : "–"}</td>
                    <td className={cls(a.total, gTotal)}>{mss(a.total)}</td><td>{mss(a.win)}</td><td>{mss(a.menu)}</td>
                    <td>{a.over != null && a.cars ? `${int(a.over)} (${Math.round((a.over / a.cars) * 100)}%)` : "–"}</td>
                    <td>{money(a.sales)}</td><td>{a.sales != null && a.cars ? "$" + (a.sales / a.cars).toFixed(2) : "–"}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
            <p className="note">
              Goals: {[...goals.values()].map((g) => `${g.brand} total ${mss(g.total_sec)}, window ${mss(g.window_sec)}, menu ${mss(g.menu_sec)}`).join(" · ") || "not set"}.
              Green is at or under goal, red is over. Totals are weighted by cars. Store notes show when you open a store.
            </p>

            <section className="trend-sec">
              <form className="row between" method="get">
                <h2>Last 14 days: average total time</h2>
                <input type="hidden" name="date" value={day} />
                {leaderId !== "all" && <input type="hidden" name="leader" value={leaderId} />}
                <div className="row">
                  <label>Store
                    <select name="store" defaultValue={trendStore}>
                      <option value="all">All shown stores</option>
                      {dtStores.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                    </select>
                  </label>
                  <button>Show</button>
                </div>
              </form>
              <div className="trend">
                <div className="tr h"><span>Day</span><span>Avg total time (line = goal {mss(trendGoal)})</span><span className="n">Time</span><span className="n">Cars</span></div>
                {pts.map(({ d, a: x }) => (
                  <div className="tr" key={d}>
                    <span>{niceDate(d)}</span>
                    <span className="bar">
                      {x?.total != null && <i className={x.total > trendGoal ? "over" : ""} style={{ width: `${((x.total / max) * 100).toFixed(1)}%` }} />}
                      <b style={{ left: `${((trendGoal / max) * 100).toFixed(1)}%` }} />
                    </span>
                    <span className={`n ${x ? cls(x.total, trendGoal) : ""}`}>{x ? mss(x.total) : "–"}</span>
                    <span className="n">{x ? int(x.cars) : "–"}</span>
                  </div>
                ))}
              </div>
            </section>
          </>
        )}
      </main>
    </div>
  );
}

type Supa = Awaited<ReturnType<typeof getSession>>["supabase"];

async function loadLeaders(supabase: Supa) {
  const { data } = await supabase
    .from("profiles")
    .select("id,email,full_name,store_access!store_access_user_id_fkey(store_id)")
    .eq("role", "multi_unit_leader")
    .eq("active", true)
    .order("full_name");
  return (data ?? []).map((l) => ({
    id: l.id as string,
    name: (l.full_name as string | null) || (l.email as string),
    stores: ((l.store_access as { store_id: string }[] | null) ?? []).map((a) => a.store_id),
  }));
}

async function loadNames(supabase: Supa, ids: string[]) {
  const uniq = [...new Set(ids)];
  if (!uniq.length) return new Map<string, string>();
  const { data } = await supabase.from("profiles").select("id,full_name,email").in("id", uniq);
  return new Map((data ?? []).map((p) => [p.id as string, (p.full_name as string | null) || (p.email as string)]));
}
