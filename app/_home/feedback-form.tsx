"use client";

import { useActionState, useState } from "react";
import { respondToFeedback, type Result } from "./actions";

/** Write the response once: send it as an update, or send it and close the Asana task. */
export function FeedbackForm({ store, id, closed, canEdit }: { store: string; id: string; closed: boolean; canEdit: boolean }) {
  const [note, setNote] = useState("");
  const [state, action, pending] = useActionState<Result, FormData>(async (_prev, form) => {
    try {
      const r = await respondToFeedback(form);
      if (r.ok) setNote("");
      return r;
    } catch {
      return { ok: false, message: "Not sent. Check your connection and try again. It won't post twice." };
    }
  }, { ok: false, message: "" });
  const message = state.message && !pending && <p className={`msg ${state.ok ? "good" : "bad"}`} role="status">{state.message}</p>;
  if (closed) return message || null;
  if (!canEdit) return null;
  return (
    <form action={action} className="ans">
      <input type="hidden" name="store" value={store} />
      <input type="hidden" name="id" value={id} />
      <label>
        What did you do for the customer?
        <textarea name="note" required maxLength={4000} value={note} onChange={(e) => setNote(e.target.value)} />
      </label>
      <div className="row">
        <button name="close" value="yes" disabled={pending}>{pending ? "Sending" : "Send and close"}</button>
        <button name="close" value="no" className="ghost" disabled={pending}>Send update, keep open</button>
        {message}
      </div>
    </form>
  );
}
