import Link from "next/link";
import { getSession } from "@/lib/session";
import type { Store } from "@/lib/data";
import { int, money, niceDate, todayET } from "@/lib/format";
import { plus } from "@/lib/projection-model";
import { pctChange, pctText } from "@/lib/sales";
import { BACK, TREND_WEEKS, addUp, buildWeeks, figures, firstDay, unevenHolidays, type Figures, type Past, type ScoreRow, type Shown, type Week } from "@/lib/scorecard";
import { THEME_OF } from "@/lib/theme";
import { Nav } from "../nav";
import { StoreBand } from "../store-band";
import { Trend } from "./trend";

const dollars = (n: number) => `$${n.toFixed(2)}`;

const MEASURES: { key: Shown; title: string; show: (n: number) => string }[] = [
  { key: "sales", title: "Sales", show: money },
  { key: "customers", title: "Customers", show: int },
  { key: "check", title: "Average check", show: dollars },
];

/** Brands whose registers don't reach the portal yet keep their place here. */
const WAITING: { brand: Store["brand"]; title: string; rows: string[] }[] = [
  { brand: "Bojangles", title: "Bojangles", rows: ["Sales", "Customers", "Average check"] },
  { brand: "AEI", title: "Exxon", rows: ["Sales", "Fuel volume", "Customers", "Average check"] },
];

const md = (d: string) => niceDate(d, { month: "short", day: "numeric" });
const wd = (d: string) => niceDate(d, { weekday: "short" });
const span = (w: Week) => (w.days.length > 1 ? `${wd(w.days[0])} to ${wd(w.days.at(-1)!)}` : wd(w.days[0]));

/** The earlier years in the order they happened: two years back, then last year. */
const PAST = BACK.map((_, y) => y).reverse();

function Change({ past }: { past: Past }) {
  const p = pctChange(past.now, past.then);
  return <span className={`cchip${p == null ? "" : p >= 0 ? " win" : " last"}`}>{p == null ? "No data" : pctText(p)}</span>;
}

function Figure({ f, years, show, big, label }: { f: Figures; years: string[]; show: (n: number) => string; big?: boolean; label: string }) {
  return (
    <div className="sc-fig">
      <span className="sc-when">{label}</span>
      <b className={big ? "lead" : undefined}>{show(f.now)}</b>
      <dl className="sc-past">
        {PAST.map((y) => <div key={y}><dt>{years[y + 1]}</dt><dd>{f.past[y].reports ? show(f.past[y].then) : "–"}</dd><dd><Change past={f.past[y]} /></dd></div>)}
      </dl>
    </div>
  );
}

function DairyQueen({ stores, rows, today }: { stores: Store[]; rows: ScoreRow[]; today: string }) {
  const weeks = buildWeeks(rows, stores.map((s) => s.id), today);
  const current = weeks[TREND_WEEKS], finished = weeks.slice(0, TREND_WEEKS);
  // Until Monday's reports arrive, the week that just finished leads.
  const running = current.days.length > 0;
  const lead = running ? current : finished[TREND_WEEKS - 1], prior = finished[TREND_WEEKS - (running ? 1 : 2)];
  if (!lead.days.length) return <p className="card">No recent Dairy Queen register reports have come in. The scorecard fills in again when they do.</p>;
  const thisYear = Number(lead.days.at(-1)!.slice(0, 4));
  const years = [0, 1, 2].map((n) => String(thisYear - n));
  const leadLabel = running ? `This week so far, ${span(lead)}` : "Last week";
  const priorLabel = running ? "Last week" : "The week before";
  const late = lead.expected - lead.reports, holidays = unevenHolidays(lead);
  const twelve = (k: Shown, id?: string) => {
    const list = finished.map((w) => (id ? w.byStore.get(id)! : w.total));
    return figures({ sales: addUp(list.map((t) => t.sales)), customers: addUp(list.map((t) => t.customers)) }, k);
  };
  const gaps = finished.flatMap((w) => PAST.filter((y) => w.total.sales.past[y].reports < w.reports).map((y) => ({ week: w.start, year: years[y + 1], n: w.reports - w.total.sales.past[y].reports })));

  return (
    <>
      <ul className="sc-rows">
        {MEASURES.map((m) => {
          const sum = twelve(m.key);
          return (
            <li key={m.key}>
              <h3>{m.title}</h3>
              <Figure f={figures(lead.total, m.key)} years={years} show={m.show} label={leadLabel} big />
              <Figure f={figures(prior.total, m.key)} years={years} show={m.show} label={priorLabel} />
              <div className="sc-trend">
                <span className="sc-when">Last {TREND_WEEKS} weeks</span>
                <ul className="sc-key">
                  {PAST.map((y) => <li key={y}><i className={`k${y + 1}`} />{years[y + 1]} <Change past={sum.past[y]} /></li>)}
                  <li><i className="k0" />{years[0]}</li>
                </ul>
                <Trend label={`Dairy Queen ${m.title.toLowerCase()}`} years={years} show={m.show} weeks={finished.map((w) => ({ start: w.start, reports: w.reports, f: figures(w.total, m.key) }))} />
              </div>
            </li>
          );
        })}
      </ul>
      <p className="note">Each percent is {years[0]} compared with that year. Average check is sales divided by customers.</p>
      {late > 0 && <p className="miss">{late === 1 ? "1 store report isn't" : `${late} store reports aren't`} in yet for these days. The earlier years leave out the same ones, so the comparison is fair.</p>}
      {holidays.length > 0 && <p className="miss">The holidays don&apos;t line up here: {holidays.map((h) => `${years[h.year]} includes ${h.name} (${niceDate(h.day)})`).join(", ")}. {running && "The finished week will be a fairer comparison."}</p>}
      <details className="fold">
        <summary>By store</summary>
        <div className="scroll">
          <table className="stack">
            <thead><tr><th>Store</th><th>Sales, {running ? "this week" : "last week"}</th>{PAST.map((y) => <th key={y}>vs {years[y + 1]}</th>)}{MEASURES.slice(1).flatMap((m) => [<th key={m.key}>{m.title}</th>, ...PAST.map((y) => <th key={`${m.key}${y}`}>vs {years[y + 1]}</th>)])}{PAST.map((y) => <th key={y}>{TREND_WEEKS}-wk sales<br />vs {years[y + 1]}</th>)}</tr></thead>
            <tbody>
              {stores.map((s) => {
                const t = lead.byStore.get(s.id)!, long = twelve("sales", s.id);
                return (
                  <tr key={s.id}>
                    <td>{s.name}<span className="loc">{s.location}</span></td>
                    {MEASURES.flatMap((m) => [<td key={m.key} data-l={m.title}>{m.show(figures(t, m.key).now)}</td>, ...PAST.map((y) => <td key={`${m.key}${y}`} data-l={`vs ${years[y + 1]}`}><Change past={figures(t, m.key).past[y]} /></td>)])}
                    {PAST.map((y) => <td key={y} data-l={`${TREND_WEEKS} wks vs ${years[y + 1]}`}><Change past={long.past[y]} /></td>)}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </details>
      <details className="fold">
        <summary>Week by week</summary>
        {MEASURES.map((m) => (
          <div className="scroll sc-weeks" key={m.key}>
            <h3>{m.title}</h3>
            <table className="stack">
              <thead><tr><th>Week</th>{PAST.map((y) => <th key={y}>{years[y + 1]}</th>)}<th>{years[0]}</th>{PAST.map((y) => <th key={y}>vs {years[y + 1]}</th>)}</tr></thead>
              <tbody>
                {[...finished].reverse().map((w) => {
                  const f = figures(w.total, m.key);
                  return (
                    <tr key={w.start}>
                      <td>{md(w.start)} to {md(plus(w.start, 6))}{w.reports < stores.length * 7 && <span className="loc miss">{w.reports} of {stores.length * 7} store reports in</span>}</td>
                      {PAST.map((y) => <td key={y} data-l={years[y + 1]}>{f.past[y].reports ? m.show(f.past[y].then) : "–"}{f.past[y].reports < w.reports && "*"}</td>)}
                      <td data-l={years[0]}>{m.show(f.now)}</td>
                      {PAST.map((y) => <td key={`p${y}`} data-l={`vs ${years[y + 1]}`}><Change past={f.past[y]} /></td>)}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ))}
        {gaps.map((g) => <p className="note" key={`${g.week}${g.year}`}>* {g.year} has no report for {g.n} of the store days in the week of {md(g.week)}. The percent leaves those days out of both years, and the chart skips that week.</p>)}
      </details>
    </>
  );
}

/** Home for the company: every brand's sales, customers and average check against the last two years. */
export async function CompanyScorecard() {
  const { supabase, me, stores } = await getSession();
  const today = todayET(), dq = stores.filter((s) => s.brand === "DQ");
  // One read per year keeps each reply (13 weeks x 4 stores) well under Supabase's 1,000-row limit.
  const replies = await Promise.all([0, ...BACK].map((back) =>
    supabase.from("sales_daily").select("store_id,business_date,net_sales,order_count")
      .in("store_id", dq.map((s) => s.id)).gte("business_date", plus(firstDay(today), -back)).lt("business_date", plus(today, -back))));
  const failed = replies.some((r) => r.error);
  const rows = replies.flatMap((r) => (r.data ?? []) as ScoreRow[]);

  return (
    <div className="page" data-theme="amg">
      <Nav me={me} active="home" />
      <main className="wrap home">
        <div>
          <h1>Company Scorecard</h1>
          <p className="sub">{niceDate(today, { weekday: "long", month: "long", day: "numeric" })}. Each week runs Monday to Sunday and is compared with the same week in the two years before.</p>
        </div>
        <section className="sc" data-theme={THEME_OF.DQ}>
          <StoreBand brand="DQ" title="Dairy Queen" sub={`${dq.length} stores`} />
          {failed ? <p className="card bad">Dairy Queen sales could not be loaded. Refresh the page to try again.</p> : <DairyQueen stores={dq} rows={rows} today={today} />}
          <p className="note">Net sales and order counts from the PAR registers. <Link href="/sales">See daily net sales</Link></p>
        </section>
        <div className="sc-pair">
          {WAITING.map((w) => {
            const n = stores.filter((s) => s.brand === w.brand).length;
            return (
              <section className="sc" data-theme={THEME_OF[w.brand]} key={w.brand}>
                <StoreBand brand={w.brand} title={w.title} sub={w.brand === "AEI" ? "AEI Food Stores" : `${n} stores`} />
                <ul className="sc-rows wait">{w.rows.map((r) => <li key={r}><h3>{r}</h3><span className="pill">Coming soon</span></li>)}</ul>
              </section>
            );
          })}
        </div>
      </main>
    </div>
  );
}
