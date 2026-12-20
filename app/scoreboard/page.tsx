import { getSession } from "@/lib/session";
import { int, isYmd, mss, niceDate, todayET } from "@/lib/format";
import { CATS, over6Pct, pts, score, type CatKey, type ScoreRow } from "@/lib/score";
import { BRAND_NAME, THEME_OF } from "@/lib/theme";
import { Nav } from "../nav";
import { DayStep } from "../day-step";

export default async function Scoreboard({ searchParams }: PageProps<"/scoreboard">) {
  const { supabase, me, stores } = await getSession();
  const sp = await searchParams;
  const today = todayET();
  // The day's HME reports land overnight, so default to yesterday.
  const yesterday = new Date(Date.parse(today + "T12:00:00Z") - 864e5).toISOString().slice(0, 10);
  const day = isYmd(sp.date) && sp.date <= today ? sp.date : yesterday;

  const dtStores = stores.filter((s) => s.has_drive_thru);
  const { data } = await supabase
    .from("drive_thru_daily")
    .select("store_id,cars,total_sec,window_pass_pct,cars_over_goal,longest_sec,greet_sec,greet_pass_pct")
    .eq("business_date", day)
    .in("store_id", dtStores.map((s) => s.id));

  const rows = ((data ?? []) as ScoreRow[]).filter((r) => r.cars > 0 && r.total_sec != null);
  const byId = new Map(dtStores.map((s) => [s.id, s]));
  const rowById = new Map(rows.map((r) => [r.store_id, r]));
  const missing = dtStores.filter((s) => !rowById.has(s.id));
  const res = score(rows);
  const n = res.n;
  const max = n * CATS.length;

  const label = (id: string) => byId.get(id)?.name ?? id;
  const dot = (id: string) => {
    const s = byId.get(id);
    return s ? <i className="dot" data-theme={THEME_OF[s.brand]} aria-hidden="true" /> : null;
  };
  const show = (k: CatKey, r: ScoreRow) => {
    switch (k) {
      case "tet": return mss(r.total_sec);
      case "cars": return `${int(r.cars)} cars`;
      case "pass": return r.window_pass_pct == null ? "–" : `${r.window_pass_pct}%`;
      case "over6": return r.cars_over_goal == null ? "–" : `${int(r.cars_over_goal)} ${r.cars_over_goal === 1 ? "car" : "cars"} (${over6Pct(r)}%)`;
      case "long": return mss(r.longest_sec);
      case "greet": return r.greet_sec == null ? "–" : `${mss(r.greet_sec)}${r.greet_pass_pct != null ? ` · ${r.greet_pass_pct}% pass` : ""}`;
    }
  };
  const place = (p: { place: number; tied: boolean }) => `${p.place}${p.tied ? " (tie)" : ""}`;
  const podium = res.overall.slice(0, 3);
  const lowest = Object.fromEntries(CATS.map((c) => [c.key, Math.min(...res.cats[c.key].map((p) => p.points))])) as Record<CatKey, number>;

  return (
    <div className="page" data-theme="amg">
      <Nav me={me} active="scoreboard" />
      <main className="wrap">
        <form className="filters" method="get">
          <div>
            <h1>D/T Scorecard · {niceDate(day)}</h1>
            <p className="sub">
              {n} of {dtStores.length} restaurants reported · {CATS.length} head-to-head categories · {max} points max
            </p>
          </div>
          <div className="row">
            <DayStep day={day} today={today} href={(d) => `/scoreboard?date=${d}`} />
            <button>Show</button>
          </div>
        </form>

        {n < 2 ? (
          <p className="card">
            {n === 0 ? "No HME numbers for this day yet." : "Only one restaurant has numbers for this day, so there is no one to compare against."} Try another day with the arrows.
          </p>
        ) : (
          <>
            <ol className="podium">
              {podium.map((o) => {
                const s = byId.get(o.store_id);
                return (
                  <li key={o.store_id} className={`pod p${o.place}`}>
                    <span className="medal">{o.place}</span>
                    {o.place === 1 && <span className="crown">{podium.filter((x) => x.place === 1).length > 1 ? "Co-winner" : "Winner"}</span>}
                    <span className="pod-brand">{s ? BRAND_NAME[s.brand] : ""}</span>
                    <span className="pod-name">{label(o.store_id)}</span>
                    <span className="pod-pts"><b>{pts(o.total)}</b> / {max} pts</span>
                  </li>
                );
              })}
            </ol>

            <section className="card">
              <h2>Overall leaderboard</h2>
              <ol className="lb">
                {res.overall.map((o) => (
                  <li key={o.store_id}>
                    <span className="lb-place">{o.place}</span>
                    <span className="lb-name">{dot(o.store_id)}{label(o.store_id)}<span className="loc">{byId.get(o.store_id)?.location}</span></span>
                    <span className="lb-bar"><i style={{ width: `${((o.total / max) * 100).toFixed(1)}%` }} /></span>
                    <span className="lb-pts">{pts(o.total)}</span>
                    <span className="chips">
                      {CATS.map((c) => {
                        const p = o.byCat[c.key];
                        const tone = p.place === 1 ? "win" : p.points === lowest[c.key] ? "last" : "";
                        return <span key={c.key} className={`cchip ${tone}`} title={`${c.name}: ${place(p)}, ${pts(p.points)} pts`}>{c.chip} {p.place}</span>;
                      })}
                    </span>
                  </li>
                ))}
                {missing.map((s) => (
                  <li key={s.id} className="miss-row">
                    <span className="lb-place">–</span>
                    <span className="lb-name">{s.name}<span className="loc">Report missing</span></span>
                  </li>
                ))}
              </ol>
            </section>

            <h2>The {CATS.length} head-to-head categories</h2>
            <p className="note">Longer bar = more points · {n} pts for 1st down to 1 for last · true ties split the points</p>
            <div className="cats">
              {CATS.map((c) => (
                <section key={c.key} className="card cat">
                  <h3><span className="tag">{c.chip}</span>{c.name}</h3>
                  <p className="note">{c.how}</p>
                  <ol>
                    {res.cats[c.key].map((p) => {
                      const r = rowById.get(p.store_id)!;
                      return (
                        <li key={p.store_id}>
                          <span className={`medal sm p${p.place}`}>{p.place}</span>
                          <span className="cat-name">{label(p.store_id)}</span>
                          <span className="cat-bar"><i className={p.place === 1 ? "win" : ""} style={{ width: `${((p.points / n) * 100).toFixed(1)}%` }} /></span>
                          <span className="cat-val">{show(c.key, r)}</span>
                          <span className="cat-pts">{pts(p.points)}{p.tied ? "*" : ""} {p.points === 1 ? "pt" : "pts"}</span>
                        </li>
                      );
                    })}
                  </ol>
                </section>
              ))}
            </div>
            <p className="note">
              Source: HME day reports. TET and cars from the Lane Total row. Pass rate is cars under Goal A at the pickup window (Service at BOJ #516 and DQ #17599).
              Cars over 6 minutes is Lane Total cars at or over Goal D (6:00), ranked by %. Longest car is the top Lane Total time.
              Greet time is the Greet average (two-lane stores combined by cars). * marks a tie. Stores missing a number place last in that category.
            </p>
          </>
        )}
      </main>
    </div>
  );
}
