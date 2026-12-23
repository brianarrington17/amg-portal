import Link from "next/link";
import { getSession } from "@/lib/session";
import type { Store } from "@/lib/data";
import { TZ, money, niceDate, todayET } from "@/lib/format";
import { loadFeedback } from "@/lib/feedback";
import { canRunStore, loadHistory, loadLanding, loadNames, type Check, type Landing, type LaborWeek } from "@/lib/landing";
import { plus } from "@/lib/projection-model";
import type { DayWeather } from "@/lib/weather";
import { THEME_OF } from "@/lib/theme";
import { Nav } from "../nav";
import { StoreBand } from "../store-band";
import { AnswerForm } from "./answer-form";
import { Items, type Row } from "./checklist";
import { FeedbackSection } from "./feedback";
import { ViewAs } from "./view-as";
import { Week, type WeekDay } from "./week";

const SOON: Record<Store["brand"], [string, string][]> = {
  DQ: [
    ["Planned hours", "Your Schedulefly schedule beside the hours used, day by day."],
    ["Labor as a share of sales", "Needs pay from Paylocity."],
    ["Food cost", "Flags when food cost runs over target."],
    ["Guest surveys", "Google stars and guest feedback."],
    ["Budget against actual", "Needs store budgets from Traverse."],
    ["Scorecard and Rocks", "Your numbers and to-dos from Success.co."],
  ],
  Bojangles: [
    ["Sales and projections", "Needs a daily sales report from the Lucas registers."],
    ["Food cost", "Flags when food cost runs over target."],
    ["Guest surveys", "Google stars and guest feedback."],
    ["Budget against actual", "Needs store budgets from Traverse."],
    ["Scorecard and Rocks", "Your numbers and to-dos from Success.co."],
  ],
  AEI: [
    ["Store sales and projections", "Needs a daily report from the Gilbarco registers."],
    ["Fuel gallons and margin", "Gallons sold beside cost and price."],
    ["Scorecard and Rocks", "Your numbers and to-dos from Success.co."],
  ],
};

const deg = (v: number | null) => (v == null ? "–" : `${Math.round(v)}°`);
const chance = (v: number | null) => (v == null ? "–" : `${v}%`);
function forecast(w: DayWeather | null) {
  if (!w) return "";
  const parts = [w.summary.toLowerCase(), w.highF == null ? "" : `high ${deg(w.highF)}`, w.lowF == null ? "" : `low ${deg(w.lowF)}`, w.precipPct == null ? "" : `${w.precipPct}% chance of rain or snow`];
  return `Forecast: ${parts.filter(Boolean).join(", ")}.`;
}

function weekDays({ outlook }: Landing): WeekDay[] {
  const top = Math.max(1, ...outlook.days.map((d) => d.net ?? d.projected ?? 0));
  return Array.from({ length: 7 }, (_, i) => plus(outlook.weekStart, i)).map((date) => {
    const d = outlook.days.find((x) => x.date === date);
    const w = outlook.weather.find((x) => x.date === date) ?? null;
    const value = d ? d.net ?? d.projected : null;
    const words = !d ? ""
      : d.kind === "actual" ? `Net sales were ${money(d.net)}.`
      : d.kind === "closed" ? `${d.holiday ? `${d.holiday}. ` : ""}No sales expected.`
      : d.projected == null ? "Not enough history to project this day."
      : `${d.kind === "waiting" ? "The register report isn't in yet. It should be" : "Expect"} about ${money(d.projected)}, most likely between ${money(d.low)} and ${money(d.high)}.`;
    const note = d?.note && d.kind !== "closed" && d.kind !== "actual" ? `${d.note.charAt(0).toUpperCase()}${d.note.slice(1)}.`.replace("..", ".") : "";
    return {
      date, name: niceDate(date, { weekday: "short" }), full: niceDate(date, { weekday: "long", month: "numeric", day: "numeric" }), today: date === outlook.today,
      weather: w && { icon: w.icon, summary: w.summary, high: deg(w.highF), low: deg(w.lowF), rain: chance(w.precipPct) },
      bar: value ? (value / top) * 100 : null, solid: d?.kind === "actual",
      amount: !d ? null : d.kind === "closed" ? "Closed" : value == null ? "–" : `$${(value / 1000).toFixed(1)}k`,
      detail: [words, note, forecast(w)].filter(Boolean).join(" ") || (date < outlook.today ? "This day is done." : "No forecast yet."),
    };
  });
}

function Labor({ week, title, current }: { week: LaborWeek; title: string; current: boolean }) {
  const f = (n: number) => Math.round(n).toLocaleString("en-US");
  const used = week.days.reduce((a, d) => a + (d.used ?? 0), 0);
  const gap = week.matrix == null ? null : used - week.matrix;
  return (
    <div className="hrs">
      <h3>{title}</h3>
      <table>
        <thead><tr><th>Day</th><th>Planned</th><th>Used</th><th>Your usual</th></tr></thead>
        <tbody>
          {week.days.map((d) => (
            <tr key={d.date}><td>{niceDate(d.date, { weekday: "short", month: "numeric", day: "numeric" })}</td><td className="later">Soon</td><td>{d.used == null ? "–" : f(d.used)}{d.missing ? "*" : ""}</td><td>{d.usual == null ? "–" : f(d.usual)}</td></tr>
          ))}
        </tbody>
        <tfoot><tr><td>{current ? "Week so far" : "Week"}</td><td className="later">Soon</td><td>{f(used)}</td><td /></tr></tfoot>
      </table>
      <p className="hrs-matrix">
        {week.matrix == null ? "Matrix hours need a full week of sales."
          : <><b>{week.matrix.toLocaleString("en-US")} matrix hours</b> at {money(week.sales)} in {current ? "projected sales" : "sales"}. {current
              ? gap! > 0 ? `Already ${f(gap!)} over.` : `${f(-gap!)} left for the week.`
              : Math.abs(gap!) < 0.5 ? "Used hours matched." : `Used hours ran ${f(Math.abs(gap!))} ${gap! > 0 ? "over" : "under"}.`}</>}
      </p>
    </div>
  );
}

export async function StoreHome({ store }: { store: Store }) {
  const { supabase, me, stores } = await getSession();
  const today = todayET(), yesterday = plus(today, -1);
  const [[page], history, feedback] = await Promise.all([loadLanding(supabase, [store]), loadHistory(supabase, store), loadFeedback([store])]);
  const names = await loadNames(supabase, [...history.map((a) => a.answered_by), ...[...page.daily, ...page.monday].flatMap((c) => c.by ?? [])]);
  const doneBy = (c: Check) => (c.done ? [...new Set((c.by ?? []).flatMap((id) => names.get(id ?? "") ?? []))].join(" and ") : "");
  const { outlook, flags, wins, labor } = page;
  const canEdit = canRunStore(me) && !page.noTables;
  const done = page.counted.filter((c) => c.done).length;
  const open = flags.filter((f) => !f.answer).length;
  const rows = (list: Check[]): Row[] => list.map((c) => ({ id: c.id, title: c.title, hint: c.locked ? `${c.go?.label} first, then you can check this off.` : doneBy(c) ? `Checked off by ${doneBy(c)}.` : c.hint, locked: c.locked, date: c.date, done: c.done, auto: !!c.auto, href: c.go?.href(store.id, yesterday), label: c.go?.label }));
  const isMonday = page.counted.length > page.daily.length;
  const next = outlook.weather.filter((w) => w.date > outlook.weekEnd);
  const hasReports = store.has_drive_thru || store.brand === "DQ" || !!page.joltThrough;
  const through = ([["drive-thru", page.driveThruThrough], ["register", page.registerThrough], ["Jolt", page.joltThrough]] as const).filter(([, d]) => d).map(([t, d], i) => `${i ? t : `${t[0].toUpperCase()}${t.slice(1)} reports are in`} through ${niceDate(d!)}`).join(", ");
  const updated = outlook.weatherUpdatedAt && new Date(outlook.weatherUpdatedAt).toLocaleString("en-US", { timeZone: TZ, weekday: "short", hour: "numeric", minute: "2-digit" });

  return (
    <div className="page" data-theme={THEME_OF[store.brand]}>
      <Nav me={me} active="stores" />
      {stores.length > 1 && <ViewAs current={store.id} admin={me.role === "company_admin"} stores={stores.map((s) => ({ id: s.id, label: `${s.name}, ${s.location}` }))} />}
      <main className="wrap home">
        <StoreBand brand={store.brand} title={store.name} sub={`${store.location} · ${niceDate(today, { weekday: "long", month: "long", day: "numeric" })}`} />
        {page.failed && <p className="card bad">Some of your numbers could not be loaded. Refresh the page, and if it keeps happening, tell Brian.</p>}
        {page.noTables && <p className="card">The checklist can&apos;t be saved yet. Its tables still need to be set up in Supabase (009_landing_page.sql).</p>}

        <section>
          <div>
            <h1>{done === page.counted.length ? "Today's checklist is done" : `Today's checklist: ${done} of ${page.counted.length} done`}</h1>
            <p className="sub">Starts fresh every morning. Each button takes you to where the work gets done.</p>
          </div>
          <div className="progress" aria-hidden="true"><i style={{ width: `${(done / page.counted.length) * 100}%` }} /></div>
          <Items store={store.id} rows={rows(page.counted)} canEdit={canEdit} />
          {!isMonday && (
            <details className="fold">
              <summary>This week&apos;s Monday list: {page.monday.filter((c) => c.done).length} of {page.monday.length} done</summary>
              <Items store={store.id} rows={rows(page.monday)} canEdit={canEdit} />
            </details>
          )}
        </section>

        <FeedbackSection store={store.id} status={feedback.status} list={feedback.byStore.get(store.id) ?? []} canEdit={canRunStore(me)} />

        <section id="week">
          <h2>{outlook.status === "ready" && outlook.projectedRest ? `Expect about ${money(Math.round(outlook.projectedRest / 100) * 100)} more this week` : "Your week ahead"}</h2>
          <div className="totals">
            {outlook.status === "ready" ? (
              <>
                <div><span>Sales so far</span><b>{money(outlook.weekToDate)}</b></div>
                <div><span>Projected, rest of week</span><b>{money(outlook.projectedRest)}</b></div>
                <div><span>Projected week</span><b>{money(outlook.projectedWeek)}</b></div>
              </>
            ) : ["Sales so far", "Projected, rest of week", "Projected week"].map((t) => <div key={t}><span>{t}</span><span className="pill">{outlook.status === "error" ? "Couldn't load" : "Coming soon"}</span></div>)}
          </div>
          <Week days={weekDays(page)} />
          <p className="note">
            {outlook.status === "ready" && "Solid bars are net sales, striped bars are projected. "}
            {outlook.weatherError ? "The forecast can't be reached right now." : `National Weather Service forecast${updated ? `, ${updated}` : ""}.`}
          </p>
          {next.length > 0 && (
            <div>
              <h3>Next week&apos;s weather so far</h3>
              <ul className="next">{next.map((w) => <li key={w.date}><b>{niceDate(w.date, { weekday: "short", month: "numeric", day: "numeric" })}</b> {deg(w.highF)} / {deg(w.lowF)}, {w.summary.toLowerCase()}</li>)}</ul>
            </div>
          )}
        </section>

        <section id="flags">
          <div>
            <h2>{!hasReports ? "Needs your attention" : !flags.length ? "Nothing needs your attention today" : !open ? "All handled for today" : `${open} thing${open > 1 ? "s need" : " needs"} your attention`}</h2>
            {through && <p className="sub">{through}.</p>}
          </div>
          {!hasReports ? (
            <p className="card soon"><span className="pill">Coming soon</span>No daily reports are connected for this store yet. Flags will start with sales and fuel.</p>
          ) : !page.driveThruThrough && !page.registerThrough && !page.joltThrough ? (
            <p className="card">No reports have come in for the last few days, so there is nothing to check yet.</p>
          ) : null}
          {flags.map((f) => {
            const max = f.bars ? Math.max(1, ...f.bars.flatMap((b) => [b.value, b.usual])) * 1.04 : 1;
            return (
              <details key={`${f.key} ${f.date}`} className={f.answer ? "flag done" : "flag"}>
                <summary>
                  <div><span className="flag-cat">{f.category}{f.answer ? ", answered" : ""}</span><h3>{f.title}</h3><p>{f.sub}</p></div>
                  <div className="flag-fig"><b>{f.figure}</b><span>{f.usual}</span></div>
                </summary>
                <div className="flag-in">
                  <div>
                    <h3>{f.heading}</h3>
                    {f.bars?.map((b) => (
                      <div className="fb" key={b.label}><span>{b.label}</span><span className="fb-bar"><i className={b.bad ? "over" : undefined} style={{ width: `${(b.value / max) * 100}%` }} /><b style={{ left: `${(b.usual / max) * 100}%` }} /></span><span>{b.text}</span></div>
                    ))}
                    {f.bars && <p className="sub">The dark line is your usual.</p>}
                    {f.list?.map((l, i) => <div className="fl-row" key={i}><span>{l.name}<small>{l.detail}</small></span><b>{l.value}</b></div>)}
                  </div>
                  <p>{f.explain}</p>
                  {f.href && (f.href.startsWith("https") ? <a href={f.href} target="_blank" rel="noreferrer">{f.linkLabel}</a> : <Link href={`${f.href}${f.href.includes("?") ? "&" : "?"}store=${store.id}`}>{f.linkLabel}</Link>)}
                  {f.answer && !canEdit && <p><b>{f.answer.reasons.join(", ")}</b>{f.answer.reasons.length > 0 && f.answer.note ? ": " : ""}{f.answer.note}</p>}
                  <AnswerForm store={store.id} flagKey={f.key} date={f.date} ask={f.ask} reasons={f.reasons} saved={f.answer && { reasons: f.answer.reasons, note: f.answer.note }} canEdit={canEdit} />
                </div>
              </details>
            );
          })}
          {wins.length > 0 && <div className="wins"><h3>Going well</h3>{wins.map((w) => <p key={w}>{w}</p>)}</div>}
          {history.length > 0 && (
            <details className="fold">
              <summary>Past answers, last 4 weeks ({history.length})</summary>
              <ul className="past">
                {history.map((a) => (
                  <li key={`${a.flag_key} ${a.flag_date}`}><span className="sub">{niceDate(a.flag_date)}{names.get(a.answered_by ?? "") ? ` · ${names.get(a.answered_by ?? "")}` : ""}</span><b>{a.title}</b><span>{[a.reasons.join(", "), a.note].filter(Boolean).join(": ")}</span></li>
                ))}
              </ul>
            </details>
          )}
        </section>

        <section>
          <h2>Labor hours</h2>
          {labor ? (
            <>
              <div className="hrs-cols"><Labor week={labor.thisWeek} title="This week" current /><Labor week={labor.lastWeek} title="Last week" current={false} /></div>
              <p className="note">Planned hours from Schedulefly are coming soon. Usual is the middle of the same weekday over the last 6 weeks. Matrix hours are from your labor matrix, before any credited hours. Used hours leave out the shared drive-thru login.{[...labor.thisWeek.days, ...labor.lastWeek.days].some((d) => d.missing) && " * Leaves out a shift with no clock-out, so the real number is higher."}</p>
            </>
          ) : <p className="card soon"><span className="pill">Coming soon</span>Planned, used and matrix hours start once this store&apos;s timecards come into the portal.</p>}
        </section>

        <section>
          <div><h2>Coming soon</h2><p className="sub">These have a place here now and turn on as each source is connected.</p></div>
          <div className="soon-grid">{SOON[store.brand].map(([t, d]) => <div className="card soon" key={t}><span className="pill">Coming soon</span><h3>{t}</h3><p className="sub">{d}</p></div>)}</div>
        </section>
      </main>
    </div>
  );
}
