import Link from "next/link";
import { getSession } from "@/lib/session";
import { addDays, int, isYmd, niceDate, todayET } from "@/lib/format";
import { CASH_COLUMNS, DISCOUNTS, DISCOUNT_GROUPS, SALES_COLUMNS, extrasTotal, overShort, registerDay, round2, usd, variance, weekStart, type CashRow, type DetailRow, type Line, type SalesDay } from "@/lib/cash";
import { THEME_OF } from "@/lib/theme";
import { Nav } from "../nav";
import { DayStep } from "../day-step";
import { StoreBand } from "../store-band";
import { CashForm } from "./form";

const SECTIONS = ["Tenders", "Taxes", "Destinations", "Discounts"];

function Lines({ lines, sign }: { lines: Line[]; sign: "+" | "−" }) {
  return lines.map((l) => (
    <tr key={l.label}>
      <td>{l.label}{l.note && <span className="loc">{l.note}</span>}</td>
      <td>{sign} {usd(l.amount)}</td>
    </tr>
  ));
}

export default async function CashPage({ searchParams }: PageProps<"/cash">) {
  const { supabase, me, stores } = await getSession();
  const sp = await searchParams;
  const today = todayET();
  const day = isYmd(sp.date) && sp.date <= today ? sp.date : addDays(today, -1);
  const store = stores.find((s) => s.id === sp.store) ?? stores.find((s) => s.brand === "DQ") ?? stores[0];

  if (!store || me.role === "maintenance") {
    return (
      <div className="page">
        <Nav me={me} active="cash" />
        <main className="wrap"><h1>Cash Balancing</h1><p className="card">Your login doesn&apos;t have a store to balance. Ask the Support Center if that&apos;s wrong.</p></main>
      </div>
    );
  }

  const ready = store.brand === "DQ";
  const mon = weekStart(day);
  const sun = addDays(mon, 6);
  const dqIds = stores.filter((s) => s.brand === "DQ").map((s) => s.id);
  // Every DQ store for the picked day (the store buttons), and the whole week for the picked store.
  const scopes = [
    { ids: dqIds, from: day, to: day },
    ...(ready ? [{ ids: [store.id], from: mon, to: sun }] : []),
  ];
  const parts = await Promise.all(
    scopes.map(async ({ ids, from, to }) => {
      const [sales, detail, cash] = await Promise.all([
        supabase.from("sales_daily").select(SALES_COLUMNS).in("store_id", ids).gte("business_date", from).lte("business_date", to),
        supabase.from("sales_daily_detail").select("store_id,business_date,section,name,quantity,total").in("store_id", ids).gte("business_date", from).lte("business_date", to).in("section", SECTIONS),
        supabase.from("cash_balance").select(CASH_COLUMNS).in("store_id", ids).gte("business_date", from).lte("business_date", to),
      ]);
      return { sales, detail, cash };
    }),
  );
  const failed = parts.some((p) => p.sales.error || p.detail.error);
  const noTable = parts.some((p) => p.cash.error);

  const result = (id: string, date: string, part = parts[parts.length - 1]) => {
    const mine = (r: { store_id: string; business_date: string }) => r.store_id === id && r.business_date === date;
    const s = ((part.sales.data ?? []) as SalesDay[]).find(mine);
    const d = ((part.detail.data ?? []) as DetailRow[]).filter(mine);
    const cash = ((part.cash.data ?? []) as unknown as CashRow[]).find(mine) ?? null;
    // Without its tender lines a day can't be balanced, so treat it as not in yet.
    const reg = s && (d.some((r) => r.section === "Tenders") || Number(s.net_sales) === 0) ? registerDay(s, d) : null;
    const extras = cash ? extrasTotal(cash) : 0;
    return { reg, cash, extras, over: reg && cash ? variance(Number(cash.deposit), reg.expected, extras) : null };
  };
  const status = (r: ReturnType<typeof result>) =>
    r.over != null ? overShort(r.over) : r.cash ? "Waiting on register" : r.reg?.expected === 0 ? "Closed" : r.reg ? "Not counted" : "Report not in yet";

  const cur = ready ? result(store.id, day) : null;
  const week = ready ? Array.from({ length: 7 }, (_, i) => addDays(mon, i)).filter((d) => d <= today).map((d) => ({ d, ...result(store.id, d) })) : [];
  // Monday through the picked day.
  const weekDiscounts = DISCOUNTS.map((_, i) => round2(week.filter((w) => w.d <= day).reduce((a, w) => a + (w.reg?.discounts[i].amount ?? 0), 0)));
  const done = week.filter((w) => w.over != null);

  return (
    <div className="page" data-theme={THEME_OF[store.brand]}>
      <Nav me={me} active="cash" />
      <main className="wrap">
        <form className="filters" method="get">
          <input type="hidden" name="store" value={store.id} />
          <div>
            <h1>Cash Balancing · {niceDate(day, { weekday: "long", month: "short", day: "numeric", year: "numeric" })}</h1>
            <p className="sub">Count the deposit and the page does the rest. Register numbers are filled in for you.</p>
          </div>
          <div className="row">
            <DayStep day={day} today={today} href={(d) => `/cash?store=${store.id}&date=${d}`} />
            <button>Show</button>
          </div>
        </form>

        {stores.length > 1 && (
          <nav className="store-tabs" aria-label="Stores">
            {stores.map((s) => (
              <Link key={s.id} href={`/cash?store=${s.id}&date=${day}`} aria-current={s.id === store.id ? "page" : undefined}>
                <b><i className="dot" data-theme={THEME_OF[s.brand]} aria-hidden="true" />{s.name}</b>
                <span>{s.brand === "DQ" ? (failed || noTable ? "–" : status(result(s.id, day, parts[0]))) : "Coming soon"}</span>
              </Link>
            ))}
          </nav>
        )}

        <StoreBand brand={store.brand} title={store.name} sub={store.location} />

        {!cur ? (
          <section className="card soon">
            <h2>Coming soon</h2>
            <p className="note">Cash balancing for {store.name} starts once its daily register reports come into the portal. Until then, keep using the Audit Sheet.</p>
          </section>
        ) : failed || noTable ? (
          <p className="card bad">{failed ? "Could not load the register numbers. Refresh the page, and if it keeps happening, tell Brian." : "Deposit counts can't be loaded yet. The cash balancing table still needs to be set up in Supabase (008_cash_balance.sql)."}</p>
        ) : (
          <>
            <div className="cash-cols">
              <CashForm key={`${store.id}_${day}`} store={store.id} date={day} expected={cur.reg?.expected ?? null} saved={cur.cash} />
              <section className="card">
                <h2>From the register report</h2>
                {!cur.reg ? (
                  <p className="note">The PAR Sales Summary for this day isn&apos;t in yet. It usually arrives the next morning.</p>
                ) : (
                  <>
                    <table className="cash-lines">
                      <tbody><Lines lines={cur.reg.plus} sign="+" /><Lines lines={cur.reg.minus} sign="−" /></tbody>
                      <tfoot><tr><td>Deposit should be</td><td>{usd(cur.reg.expected)}</td></tr></tfoot>
                    </table>
                    <dl className="cash-facts">
                      {cur.reg.counts.map((c) => <div key={c.label}><dt>{c.label}</dt><dd>{int(c.n)}</dd></div>)}
                    </dl>
                    {DISCOUNT_GROUPS.map((g) => {
                      const rows = DISCOUNTS.map((d, i) => ({ ...d, ...cur.reg!.discounts[i], week: weekDiscounts[i] })).filter((d) => d.group === g);
                      return (
                        <table key={g} className="cash-lines cash-disc">
                          <thead><tr><th>{g}</th><th>Used</th><th>This day</th><th>Week so far</th></tr></thead>
                          <tbody>
                            {rows.map((d) => <tr key={d.name}><td>{d.label}</td><td>{int(d.used)}</td><td>{usd(d.amount)}</td><td>{usd(d.week)}</td></tr>)}
                          </tbody>
                          <tfoot>
                            <tr><td>Total</td><td>{int(rows.reduce((a, d) => a + d.used, 0))}</td><td>{usd(round2(rows.reduce((a, d) => a + d.amount, 0)))}</td><td>{usd(round2(rows.reduce((a, d) => a + d.week, 0)))}</td></tr>
                          </tfoot>
                        </table>
                      );
                    })}
                    <p className="note">Dollars are the amount taken off. They don&apos;t change what the deposit should be.</p>
                  </>
                )}
              </section>
            </div>

            <section className="card">
              <h2>Week of {niceDate(mon, { month: "short", day: "numeric" })} to {niceDate(sun, { month: "short", day: "numeric" })}</h2>
              <div className="scroll">
                <table className="stack">
                  <thead><tr><th>Day</th><th>Report sales</th><th>Paid outs &amp; charges added</th><th>Should be</th><th>Deposit</th><th>Over / short</th></tr></thead>
                  <tbody>
                    {week.map((w) => (
                      <tr key={w.d}>
                        <td><Link href={`/cash?store=${store.id}&date=${w.d}`}>{niceDate(w.d)}</Link></td>
                        <td data-l="Report sales">{w.reg ? usd(w.reg.plus[0].amount) : "–"}</td>
                        <td data-l="Added">{w.extras ? usd(w.extras) : "–"}</td>
                        <td data-l="Should be">{w.reg ? usd(round2(w.reg.expected - w.extras)) : "–"}</td>
                        <td data-l="Deposit">{w.cash ? usd(Number(w.cash.deposit)) : "–"}</td>
                        <td data-l="Over / short">{status(w)}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr>
                      <td>{done.length} {done.length === 1 ? "day" : "days"} balanced</td>
                      <td data-l="Report sales">{usd(round2(done.reduce((a, w) => a + w.reg!.plus[0].amount, 0)))}</td>
                      <td data-l="Added">{usd(round2(done.reduce((a, w) => a + w.extras, 0)))}</td>
                      <td data-l="Should be">{usd(round2(done.reduce((a, w) => a + w.reg!.expected - w.extras, 0)))}</td>
                      <td data-l="Deposit">{usd(round2(done.reduce((a, w) => a + Number(w.cash!.deposit), 0)))}</td>
                      <td data-l="Over / short">{done.length ? overShort(round2(done.reduce((a, w) => a + w.over!, 0))) : "–"}</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </section>
            <p className="note">Same math as the Audit Sheet: deposit plus everything paid another way, less taxes, charity, activated gift cards and tips, compared with Report Sales. Register numbers come from the PAR Sales Summary. The week totals only include days that are balanced.</p>
          </>
        )}
      </main>
    </div>
  );
}
