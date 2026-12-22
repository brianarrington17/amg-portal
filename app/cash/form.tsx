"use client";

import { useActionState, useState } from "react";
import { DENOMS, EXTRAS, overShort, usd, variance, type CashRow, type DenomKey, type ExtraKey } from "@/lib/cash";
import { saveCash, type SaveState } from "./actions";

type Props = { store: string; date: string; expected: number | null; saved: CashRow | null };

const clean = (s: string) => s.replace(/[$,\s]/g, "");
const num = (s: string) => (clean(s) === "" ? 0 : Number(clean(s)));
const isMoney = (s: string) => /^(\d+(\.\d{0,2})?|\.\d{1,2})?$/.test(clean(s));

/** Deposit count with the day's result worked out as the manager types. */
export function CashForm({ store, date, expected, saved }: Props) {
  // Each bill or coin can be typed as how many, or as the dollar amount (the way the Audit Sheet did it).
  const [counts, setCounts] = useState(
    () => Object.fromEntries(DENOMS.map((d) => [d.key, { n: saved?.[d.key] ? String(saved[d.key]) : "", amt: saved?.[d.key] ? ((saved[d.key] * d.cents) / 100).toFixed(2) : "" }])) as Record<DenomKey, { n: string; amt: string }>,
  );
  const [money, setMoney] = useState(
    () => Object.fromEntries(["checks", ...EXTRAS.map((e) => e.key)].map((k) => { const x = Number(saved?.[k as ExtraKey] ?? 0); return [k, x ? x.toFixed(2) : ""]; })) as Record<"checks" | ExtraKey, string>,
  );
  const [state, action, pending] = useActionState<SaveState, FormData>(saveCash, { ok: false, message: "" });

  const setN = (k: DenomKey, cents: number, n: string) =>
    setCounts((c) => ({ ...c, [k]: { n, amt: /^\d+$/.test(clean(n)) ? ((num(n) * cents) / 100).toFixed(2) : "" } }));
  const setAmt = (k: DenomKey, cents: number, amt: string) => {
    const c = Math.round(num(amt) * 100);
    setCounts((all) => ({ ...all, [k]: { amt, n: clean(amt) && isMoney(amt) && c % cents === 0 ? String(c / cents) : "" } }));
  };

  const badDenoms = DENOMS.filter((d) => (clean(counts[d.key].amt) && !clean(counts[d.key].n)) || !/^\d*$/.test(clean(counts[d.key].n)));
  const badMoney = Object.values(money).some((m) => !isMoney(m));
  const depositCents = DENOMS.reduce((a, d) => a + (/^\d+$/.test(clean(counts[d.key].n)) ? num(counts[d.key].n) * d.cents : 0), 0);
  const deposit = depositCents / 100 + (isMoney(money.checks) ? num(money.checks) : 0);
  const extras = EXTRAS.reduce((a, e) => a + (isMoney(money[e.key]) ? num(money[e.key]) : 0), 0);
  const started = clean(money.checks) !== "" || DENOMS.some((d) => clean(counts[d.key].n) !== "");
  const invalid = badDenoms.length > 0 || badMoney;

  return (
    <form action={action} className="card cash-form">
      <input type="hidden" name="store" value={store} />
      <input type="hidden" name="date" value={date} />
      <h2>Count the deposit</h2>
      <p className="note">Type how many of each, or type the dollar amount. The other box fills itself in.</p>
      <div className="count" role="group" aria-label="Deposit count">
        <span className="count-h" /><span className="count-h">How many</span><span className="count-h">Amount</span>
        {DENOMS.map((d) => {
          const bad = badDenoms.includes(d);
          return (
            <div className="count-row" key={d.key}>
              <b>{d.label}</b>
              <input name={d.key} aria-label={`${d.label}, how many`} aria-invalid={bad} inputMode="numeric" autoComplete="off" value={counts[d.key].n} onChange={(e) => setN(d.key, d.cents, e.target.value)} placeholder="0" />
              <input aria-label={`${d.label}, dollar amount`} aria-invalid={bad} inputMode="decimal" autoComplete="off" value={counts[d.key].amt} onChange={(e) => setAmt(d.key, d.cents, e.target.value)} placeholder="0.00" />
              {bad && <small className="bad">{d.label} can&apos;t add up to that amount.</small>}
            </div>
          );
        })}
        <div className="count-row">
          <b>Checks</b><span />
          <input name="checks" aria-label="Checks, dollar amount" aria-invalid={!isMoney(money.checks)} inputMode="decimal" autoComplete="off" value={money.checks} onChange={(e) => setMoney((m) => ({ ...m, checks: e.target.value }))} placeholder="0.00" />
        </div>
        <div className="count-row count-total"><b>Deposit</b><span /><b>{usd(deposit)}</b></div>
      </div>

      <details className="extras" open={extras > 0 || undefined}>
        <summary>Paid outs or charge accounts not on the register</summary>
        <p className="note">Only needed when cash left the drawer without being rung as a paid out, or a sale went on a charge account.</p>
        <div className="extras-grid">
          {EXTRAS.map((e) => (
            <label key={e.key}>{e.label}
              <input name={e.key} aria-invalid={!isMoney(money[e.key])} inputMode="decimal" autoComplete="off" value={money[e.key]} onChange={(ev) => setMoney((m) => ({ ...m, [e.key]: ev.target.value }))} placeholder="0.00" />
            </label>
          ))}
        </div>
      </details>
      <label>Notes<textarea name="notes" defaultValue={saved?.notes ?? ""} maxLength={1000} placeholder="Anything that explains an over or short" /></label>

      <div className="result" role="status">
        {expected == null ? (
          <><span>The register report for this day isn&apos;t in yet</span><strong>{usd(deposit)} counted</strong><span>Save your count now. The result shows here once the report arrives.</span></>
        ) : (
          <>
            <span>Should be {usd(expected - extras)} · counted {started ? usd(deposit) : "nothing yet"}</span>
            <strong>{started ? overShort(variance(deposit, expected, extras)) : "Not counted yet"}</strong>
          </>
        )}
      </div>
      <div className="row">
        <button disabled={pending || invalid || !started}>{pending ? "Saving…" : saved ? "Update count" : "Save count"}</button>
        {state.message && <p className={`msg ${state.ok ? "good" : "bad"}`} role="status">{state.message}</p>}
      </div>
    </form>
  );
}
