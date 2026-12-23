import { getSession } from "@/lib/session";
import type { Store } from "@/lib/data";
import { int, isYmd, mss, niceDate, todayET } from "@/lib/format";
import { THEME_OF } from "@/lib/theme";
import { Nav } from "../nav";
import { DayStep } from "../day-step";
import { StoreBand } from "../store-band";
import { canRunStore } from "@/lib/landing";
import { Opened } from "./opened";

type Daypart = {
  store_id: string;
  daypart: string;
  start_time: string;
  end_time: string;
  cars: number;
  total_sec: number | null;
  window_sec: number | null;
  menu_sec: number | null;
  window_goal_sec: number | null;
  window_pass_pct: number | null;
  total_goal_d_sec: number | null;
  cars_over_goal_d: number | null;
  longest_sec: number | null;
};

/** "13:30:00" -> "1:30 PM" */
function clock(t: string) {
  const [h, m] = t.split(":").map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

export default async function DaypartPage({ searchParams }: PageProps<"/daypart">) {
  const { supabase, me, stores } = await getSession();
  const sp = await searchParams;
  const today = todayET();
  // HME reports land overnight, so open on yesterday.
  const yesterday = new Date(Date.parse(today + "T12:00:00Z") - 864e5).toISOString().slice(0, 10);
  const day = isYmd(sp.date) && sp.date <= today ? sp.date : yesterday;

  const dtStores = stores.filter((s) => s.has_drive_thru);
  const pick = typeof sp.store === "string" && dtStores.some((s) => s.id === sp.store) ? sp.store : dtStores.length === 1 ? dtStores[0].id : "all";
  const shown = pick === "all" ? dtStores : dtStores.filter((s) => s.id === pick);

  const { data } = await supabase
    .from("drive_thru_daypart")
    .select("store_id,daypart,start_time,end_time,cars,total_sec,window_sec,menu_sec,window_goal_sec,window_pass_pct,total_goal_d_sec,cars_over_goal_d,longest_sec")
    .eq("business_date", day)
    .in("store_id", shown.map((s) => s.id))
    .order("start_time");
  const rows = (data ?? []) as Daypart[];
  const one: Store | undefined = shown.length === 1 ? shown[0] : undefined;
  const href = (d: string) => `/daypart?${new URLSearchParams(pick === "all" ? { date: d } : { date: d, store: pick })}`;

  return (
    <div className="page" data-theme={one ? THEME_OF[one.brand] : "amg"}>
      <Nav me={me} active="daypart" />
      {one && day === yesterday && canRunStore(me) && <Opened store={one.id} />}
      <main className="wrap">
        {one && <StoreBand brand={one.brand} title={one.name} sub={one.location} />}
        <form className="filters" method="get">
          <h1>D/T Daypart Data · {niceDate(day)}</h1>
          <div className="row">
            {dtStores.length > 1 && (
              <label>Store
                <select name="store" defaultValue={pick}>
                  <option value="all">All stores</option>
                  {dtStores.map((s) => <option key={s.id} value={s.id}>{s.name} · {s.location}</option>)}
                </select>
              </label>
            )}
            <DayStep day={day} today={today} href={href} />
            <button>Show</button>
          </div>
        </form>

        {shown.map((s) => {
          const list = rows.filter((r) => r.store_id === s.id);
          return (
            <section key={s.id} className="dp-store">
              {!one && <h2><i className="dot" data-theme={THEME_OF[s.brand]} aria-hidden="true" />{s.name} <span className="loc-inline">{s.location}</span></h2>}
              {list.length === 0 ? (
                <p className="note">No daypart report for this day.</p>
              ) : (
                <div className="scroll">
                  <table className="stack">
                    <thead>
                      <tr><th>Daypart</th><th>Cars</th><th>Total time</th><th>Menu</th><th>Window</th><th>Window pass</th><th>Over goal D</th><th>Longest</th></tr>
                    </thead>
                    <tbody>
                      {list.map((r) => {
                        const passCls = r.window_pass_pct == null ? "" : r.window_pass_pct >= 65 ? "ok" : "no";
                        return (
                          <tr key={r.daypart}>
                            <td>{r.daypart}<span className="loc">{clock(r.start_time)} to {clock(r.end_time)}</span></td>
                            <td data-l="Cars">{int(r.cars)}</td>
                            <td data-l="Total time">{mss(r.total_sec)}</td>
                            <td data-l="Menu">{mss(r.menu_sec)}</td>
                            <td data-l="Window">{mss(r.window_sec)}{r.window_goal_sec != null && <span className="loc">goal {mss(r.window_goal_sec)}</span>}</td>
                            <td data-l="Window pass" className={passCls}>{r.window_pass_pct == null ? "–" : `${r.window_pass_pct}%`}</td>
                            <td data-l="Over goal D">
                              {r.cars_over_goal_d == null || !r.cars ? "–" : `${int(r.cars_over_goal_d)} (${Math.round((r.cars_over_goal_d / r.cars) * 100)}%)`}
                              {r.total_goal_d_sec != null && <span className="loc">at {mss(r.total_goal_d_sec)}+</span>}
                            </td>
                            <td data-l="Longest">{mss(r.longest_sec)}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          );
        })}
        <p className="note">
          Source: HME daypart reports. Window pass is cars under Goal A at the pickup window (Service at BOJ #516 and DQ #17599); green is 65% or better.
          Over goal D counts cars at or over that daypart&apos;s Goal D.
        </p>
      </main>
    </div>
  );
}
