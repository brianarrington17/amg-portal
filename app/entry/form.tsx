"use client";

import { useActionState, useEffect, useMemo, useState } from "react";
import type { Entry, Store } from "@/lib/data";
import { mss } from "@/lib/format";
import { THEME_OF } from "@/lib/theme";
import { StoreBand } from "../store-band";
import { saveDay, type SaveState } from "./actions";

type Props = { stores: Store[]; entries: Entry[]; today: string; initialStore?: string; initialDate?: string };
const FIELDS = ["cars", "sales", "total", "window", "menu", "over", "notes"] as const;
type Values = Record<(typeof FIELDS)[number], string>;

function valuesFrom(e?: Entry): Values {
  return {
    cars: e?.cars != null ? String(e.cars) : "",
    sales: e?.dt_sales != null ? String(e.dt_sales) : "",
    total: e?.total_sec != null ? mss(e.total_sec) : "",
    window: e?.window_sec != null ? mss(e.window_sec) : "",
    menu: e?.menu_sec != null ? mss(e.menu_sec) : "",
    over: e?.cars_over_goal != null ? String(e.cars_over_goal) : "",
    notes: e?.notes ?? "",
  };
}

export function EntryForm({ stores, entries, today, initialStore, initialDate }: Props) {
  const byKey = useMemo(() => new Map(entries.map((e) => [`${e.store_id}_${e.business_date}`, e])), [entries]);
  const [store, setStore] = useState(initialStore ?? stores[0].id);
  useEffect(() => {
    if (initialStore) return;
    try {
      const saved = localStorage.getItem("amg-store");
      if (saved && stores.some((s) => s.id === saved)) setStore(saved);
    } catch {}
  }, [initialStore, stores]);
  const [date, setDate] = useState(initialDate ?? today);
  const existing = byKey.get(`${store}_${date}`);
  const [vals, setVals] = useState<Values>(() => valuesFrom(existing));
  const [state, action, pending] = useActionState<SaveState, FormData>(saveDay, { ok: false, message: "" });

  // Picking another store or day loads what's already logged for it.
  useEffect(() => {
    setVals(valuesFrom(byKey.get(`${store}_${date}`)));
  }, [store, date, byKey]);

  const set = (k: keyof Values) => (ev: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setVals((v) => ({ ...v, [k]: ev.target.value }));

  const current = stores.find((s) => s.id === store) ?? stores[0];

  // The form wears the picked store's brand theme.
  return (
    <section className="stack-form" data-theme={THEME_OF[current.brand]}>
    <StoreBand brand={current.brand} title={current.name} sub={current.location} />
    <form action={action} className="card entry">
      <label>Store
        <select name="store" value={store} onChange={(e) => { setStore(e.target.value); try { localStorage.setItem("amg-store", e.target.value); } catch {} }}>
          {stores.map((s) => <option key={s.id} value={s.id}>{s.name} · {s.location}</option>)}
        </select>
      </label>
      <label>Date<input type="date" name="date" value={date} max={today} onChange={(e) => setDate(e.target.value)} required /></label>
      <label>Drive-thru cars<input name="cars" inputMode="numeric" value={vals.cars} onChange={set("cars")} placeholder="e.g. 412" required /></label>
      <label>Drive-thru sales ($)<input name="sales" inputMode="decimal" value={vals.sales} onChange={set("sales")} placeholder="e.g. 4,850" /></label>
      <label>Avg total time<small>Menu board to pull-away</small><input name="total" value={vals.total} onChange={set("total")} placeholder="e.g. 3:55" required /></label>
      <label>Avg window time<small>Time at the pickup window</small><input name="window" value={vals.window} onChange={set("window")} placeholder="e.g. 0:58" /></label>
      <label>Avg menu board time<input name="menu" value={vals.menu} onChange={set("menu")} placeholder="e.g. 0:42" /></label>
      <label>Cars over goal<small>From the timer report</small><input name="over" inputMode="numeric" value={vals.over} onChange={set("over")} placeholder="e.g. 61" /></label>
      <label className="full">Notes<textarea name="notes" value={vals.notes} onChange={set("notes")} maxLength={1000} placeholder="Staffing, equipment, weather, promos" /></label>
      <div className="row full">
        <button disabled={pending}>{pending ? "Saving…" : existing ? "Update day" : "Save day"}</button>
        {state.message ? (
          <p className={`msg ${state.ok ? "good" : "bad"}`} role="status">{state.message}</p>
        ) : existing ? (
          <p className="msg miss">This day is already logged. Saving will update it.</p>
        ) : null}
      </div>
    </form>
    </section>
  );
}
