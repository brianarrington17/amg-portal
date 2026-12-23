"use client";

import Link from "next/link";
import { useOptimistic, useState, useTransition } from "react";
import { setCheck } from "./actions";

export type Row = { id: string; title: string; hint?: string; date: string; done: boolean; auto: boolean; locked?: boolean; href?: string; label?: string };

function Item({ store, row, canEdit }: { store: string; row: Row; canEdit: boolean }) {
  const [done, setDone] = useOptimistic(row.done);
  const [error, setError] = useState("");
  const [, start] = useTransition();
  const toggle = (next: boolean) =>
    start(async () => {
      setDone(next);
      try {
        const r = await setCheck(store, row.id, row.date, next);
        setError(r.message);
      } catch {
        setError("Not saved. Check your connection and try again.");
      }
    });
  return (
    <li className={done ? "ck-item done" : "ck-item"}>
      <label className="ck-box"><input type="checkbox" aria-label={row.title} checked={done} disabled={row.auto || row.locked || !canEdit} onChange={(e) => toggle(e.target.checked)} /></label>
      <div>
        <h3>{row.title}</h3>
        {row.hint && <p>{row.hint}</p>}
        {error && <p className="bad" role="alert">{error}</p>}
      </div>
      {!row.href ? <span className="pill">Page coming soon</span>
        : row.href.startsWith("#") ? !done && <a className="goto" href={row.href}>{row.label}</a>
        : row.href.startsWith("https") ? <a className="goto" href={row.href} target="_blank" rel="noreferrer">{row.label}</a>
        : <Link className="goto" href={row.href}>{row.label}</Link>}
    </li>
  );
}

export function Items({ store, rows, canEdit }: { store: string; rows: Row[]; canEdit: boolean }) {
  return <ul className="ck">{rows.map((r) => <Item key={`${r.id} ${r.date}`} store={store} row={r} canEdit={canEdit} />)}</ul>;
}
