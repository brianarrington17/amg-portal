"use client";

import { useActionState, useState } from "react";
import { saveAnswer, type Result } from "./actions";

type Props = { store: string; flagKey: string; date: string; ask: string; reasons: string[]; saved: { reasons: string[]; note: string | null } | null; canEdit: boolean };

/** Tap what fits, add a note, save. Saving again changes the answer. */
export function AnswerForm({ store, flagKey, date, ask, reasons, saved, canEdit }: Props) {
  const [state, action, pending] = useActionState<Result, FormData>(saveAnswer, { ok: false, message: "" });
  const [picked, setPicked] = useState(saved?.reasons ?? []);
  const [note, setNote] = useState(saved?.note ?? "");
  if (!canEdit) return <p className="sub">{saved ? "" : "The manager hasn't answered this yet."}</p>;
  return (
    <form action={action} className="ans">
      <input type="hidden" name="store" value={store} />
      <input type="hidden" name="key" value={flagKey} />
      <input type="hidden" name="date" value={date} />
      <fieldset>
        <legend>{ask}</legend>
        <p className="sub">Tap what fits. Your leader sees the answer with the numbers.</p>
        <div className="picks">
          {reasons.map((r) => (
            <label key={r}>
              <input type="checkbox" name="reason" value={r} checked={picked.includes(r)} onChange={(e) => setPicked((p) => (e.target.checked ? [...p, r] : p.filter((x) => x !== r)))} />
              <span>{r}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <textarea name="note" aria-label="Add a note" placeholder="Add a note (optional)" maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} />
      <div className="row">
        <button disabled={pending}>{pending ? "Saving" : saved ? "Update answer" : "Save answer"}</button>
        {state.message && !pending && <p className={`msg ${state.ok ? "good" : "bad"}`} role="status">{state.message}</p>}
      </div>
    </form>
  );
}
