import { getSession } from "@/lib/session";
import { int, isYmd, money, niceDate, todayET } from "@/lib/format";
import { PERIODS, YEAR_BACK, moneyShort, pctChange, pctText, periodRange, rangeLabel, summarize, type SalesRow, type Sum } from "@/lib/sales";
import { THEME_OF, themeFor } from "@/lib/theme";
import { Nav } from "../nav";
import { DayStep } from "../day-step";

const LONGEST = Math.max(...PERIODS.map((p) => p.days));

/** Green/red chip comparing this year with one prior year. */
function Chip({ cur, prev, label }: { cur: Sum; prev: Sum; label: string }) {
  const p = pctChange(cur.net, prev.net);
  if (p == null) return <span className="cchip" title="No sales to compare">– {label}</span>;
  return <span className={`cchip ${p >= 0 ? "win" : "last"}`}>{pctText(p)} {label}</span>;
}

export default async function SalesPage({ searchParams }: PageProps<"/sales">) {
  const { supabase, me, stores } = await getSession();
  const sp = await searchParams;
  const today = todayET();
  // The day's PAR reports are filed overnight, so open on yesterday.
  const yesterday = new Date(Date.parse(today + "T12:00:00Z") - 864e5).toISOString().slice(0, 10);
  const day = isYmd(sp.date) && sp.date <= today ? sp.date : yesterday;

  // One query per comparison year (84 days x stores each) keeps every reply under Supabase's 1,000-row cap.
  const replies = await Promise.all(
    YEAR_BACK.map((back) => {
      const { start, end } = periodRange(day, LONGEST, back);
      return supabase
        .from("sales_daily")
        .select("store_id,business_date,net_sales,order_count")
        .gte("business_date", start)
        .lte("business_date", end)
        .in("store_id", stores.map((s) => s.id));
    }),
  );
  const rows = replies.flatMap((r) => (r.data ?? []) as SalesRow[]);
  const failed = replies.some((r) => r.error);

  // Only stores whose register reports come in (DQ today) get a column.
  const withData = new Set(rows.map((r) => r.store_id));
  const shown = stores.filter((s) => withData.has(s.id));
  const { sums, totals } = summarize(rows, day, shown.map((s) => s.id));
  const yy = YEAR_BACK.map((back) => `'${periodRange(day, 1, back).end.slice(2, 4)}`);
  const brands = [...new Set(shown.map((s) => s.brand))];

  return (
    <div className="page" data-theme={themeFor(shown.length ? shown : stores)}>
      <Nav me={me} active="sales" />
      <main className="wrap">
        <form className="filters" method="get">
          <div>
            <h1>Daily Net Sales · {niceDate(day, { weekday: "long", month: "short", day: "numeric", year: "numeric" })}</h1>
            <p className="sub">
              {shown.length} {shown.length === 1 ? "store" : "stores"} · 3 years side by side · day, 7 days and 12 weeks
            </p>
          </div>
          <div className="row">
            <DayStep day={day} today={today} href={(d) => `/sales?date=${d}`} />
            <button>Show</button>
          </div>
        </form>

        {failed && <p className="card bad">Could not load sales. Refresh the page, and if it keeps happening, tell Brian.</p>}

        {!failed && shown.length === 0 ? (
          <p className="card">No register sales for your stores yet. Daily sales come from the PAR Sales Summary, so only Dairy Queen stores have them for now.</p>
        ) : (
          <>
            <section className="kpis sales-kpis">
              {PERIODS.map((p) => {
                const t = totals[p.key];
                const expected = p.days * shown.length;
                return (
                  <div key={p.key} className="kpi">
                    <span>{p.title} · {shown.length} stores</span>
                    <div className="big">{money(t[0].net)}</div>
                    <div className="chips">
                      <Chip cur={t[0]} prev={t[1]} label={`vs ${yy[1]}`} />
                      <Chip cur={t[0]} prev={t[2]} label={`vs ${yy[2]}`} />
                    </div>
                    <span>{yy[1]} {money(t[1].net)} · {yy[2]} {money(t[2].net)}</span>
                    <span>{int(t[0].orders)} orders · {t[0].orders ? `$${(t[0].net / t[0].orders).toFixed(2)} avg` : "–"}</span>
                    {t[0].days < expected && <span className="miss">{t[0].days} of {expected} store-days on file</span>}
                  </div>
                );
              })}
            </section>

            {PERIODS.map((p) => {
              const ranges = YEAR_BACK.map((back) => periodRange(day, p.days, back));
              const max = Math.max(1, ...sums[p.key].flatMap((m) => [...m.values()].map((s) => s.net)));
              return (
                <section key={p.key} className="card sales-sec">
                  <div className="row between">
                    <h2><span className="tag">{p.tag}</span> {p.title}</h2>
                    <p className="note">{p.sub}</p>
                  </div>
                  <ul className="yr-key" aria-label="Years">
                    {ranges.map((r, y) => <li key={y}><i className={`y${y}`} />{rangeLabel(r.start, r.end)}</li>).reverse()}
                  </ul>
                  <div className="yr-chart">
                    {shown.map((s) => {
                      const ss = YEAR_BACK.map((_, y) => sums[p.key][y].get(s.id)!);
                      const short = ss.some((x) => x.days > 0 && x.days < p.days) || (ss[0].days === 0);
                      return (
                        <figure key={s.id} className="yr-group">
                          <div className="yr-bars">
                            {[2, 1, 0].map((y) => (
                              <div key={y} className="yr-col" title={`${rangeLabel(ranges[y].start, ranges[y].end)}: ${money(ss[y].net)}${ss[y].days < p.days ? ` (${ss[y].days} of ${p.days} days)` : ""}`}>
                                <b className={y === 0 ? "cy" : ""}>{ss[y].days ? (p.days === 1 ? money(ss[y].net) : moneyShort(ss[y].net)) : "–"}</b>
                                <i className={`y${y}`} style={{ height: `${((ss[y].net / max) * 100).toFixed(1)}%` }} />
                              </div>
                            ))}
                          </div>
                          <figcaption>
                            <span className="yr-store"><i className="dot" data-theme={THEME_OF[s.brand]} aria-hidden="true" />{s.name}</span>
                            <span className="loc">{s.location}</span>
                            <span className="chips">
                              <Chip cur={ss[0]} prev={ss[1]} label={`vs ${yy[1]}`} />
                              <Chip cur={ss[0]} prev={ss[2]} label={`vs ${yy[2]}`} />
                            </span>
                            {short && (
                              <span className="miss note">
                                {ss[0].days === 0 ? "Not in yet" : `Missing days: ${YEAR_BACK.map((_, y) => (ss[y].days < p.days ? `${yy[y]} has ${ss[y].days} of ${p.days}` : null)).filter(Boolean).join(", ")}`}
                              </span>
                            )}
                          </figcaption>
                        </figure>
                      );
                    })}
                  </div>
                </section>
              );
            })}

            <section className="card">
              <h2>Store detail · {niceDate(day)}</h2>
              <div className="scroll">
                <table className="stack">
                  <thead>
                    <tr><th>Store</th><th>Net sales</th><th>vs {yy[1]}</th><th>Orders</th><th>Avg order</th><th>7-day net</th><th>vs {yy[1]}</th></tr>
                  </thead>
                  <tbody>
                    {shown.map((s) => {
                      const d = sums.day.map((m) => m.get(s.id)!);
                      const w = sums.week.map((m) => m.get(s.id)!);
                      const pd = pctChange(d[0].net, d[1].net);
                      const pw = pctChange(w[0].net, w[1].net);
                      return (
                        <tr key={s.id}>
                          <td>{s.name}<span className="loc">{s.location}</span></td>
                          <td data-l="Net sales">{d[0].days ? money(d[0].net) : "Not in yet"}</td>
                          <td data-l={`vs ${yy[1]}`} className={pd == null ? "" : pd >= 0 ? "good" : "bad"}>{pd == null ? "–" : pctText(pd)}</td>
                          <td data-l="Orders">{d[0].days ? int(d[0].orders) : "–"}</td>
                          <td data-l="Avg order">{d[0].orders ? `$${(d[0].net / d[0].orders).toFixed(2)}` : "–"}</td>
                          <td data-l="7-day net">{money(w[0].net)}</td>
                          <td data-l={`vs ${yy[1]}`} className={pw == null ? "" : pw >= 0 ? "good" : "bad"}>{pw == null ? "–" : pctText(pw)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>

            <p className="note">
              Source: PAR Sales Summary (net sales), filed daily{brands.length === 1 && brands[0] === "DQ" ? " for the Dairy Queen stores" : ""}. Comparison periods are 364 and 728 days earlier, so weekdays line up.
              Bar heights are scaled within each section. Totals add the daily reports on file, and any missing day is called out under its store.
            </p>
          </>
        )}
      </main>
    </div>
  );
}
