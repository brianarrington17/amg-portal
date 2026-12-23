import type { Feedback, FeedbackResult } from "@/lib/feedback";
import { niceDate } from "@/lib/format";
import { FeedbackForm } from "./feedback-form";

const age = (f: Feedback) => (f.closed ? "Closed" : f.daysOpen < 1 ? "Today" : `${f.daysOpen} day${f.daysOpen > 1 ? "s" : ""}`);

/** Outstanding customer feedback from Asana. Answers go back to the same Asana task. */
export function FeedbackSection({ store, status, list, canEdit }: { store: string; status: FeedbackResult["status"]; list: Feedback[]; canEdit: boolean }) {
  const open = list.filter((f) => !f.closed).length;
  return (
    <section id="feedback">
      <div>
        <h2>{status !== "ready" ? "Customer feedback" : open ? `${open} customer feedback${open > 1 ? "s" : ""} to answer` : "No customer feedback waiting"}</h2>
        {status === "ready" && open > 0 && <p className="sub">Call the customer, then write what you did. It goes straight to Asana, so you don&apos;t have to open it there.</p>}
      </div>
      {status === "off" && <p className="card soon"><span className="pill">Coming soon</span>Customer feedback shows here once the portal is connected to Asana.</p>}
      {status === "error" && <p className="card bad">Customer feedback could not be loaded from Asana. Refresh the page, and if it keeps happening, tell Brian.</p>}
      {list.map((f) => (
        <details key={f.id} className={f.closed ? "flag done" : "flag"}>
          <summary>
            <div><span className="flag-cat">Customer feedback{f.closed ? ", closed" : ""}</span><h3>{f.title}</h3><p>Received {niceDate(f.received)}{f.assignee ? `, assigned to ${f.assignee}` : ""}</p></div>
            <div className="flag-fig"><b>{age(f)}</b><span>{f.closed ? "in Asana" : f.daysOpen < 1 ? "came in" : "open"}</span></div>
          </summary>
          <div className="flag-in">
            {f.details && <p className="fb-text">{f.details}</p>}
            {f.comments.length > 0 && (
              <div>
                <h3>Notes so far</h3>
                <ul className="past">{f.comments.map((c) => <li key={c.id}><span className="sub">{niceDate(c.date)} · {c.by}</span><span className="fb-text">{c.text}</span></li>)}</ul>
              </div>
            )}
            <div className="fb-act">
              {f.phone && !f.closed && <a className="goto quiet" href={`tel:+1${f.phone.replace(/-/g, "")}`}>Call {f.phone}</a>}
              <a href={f.url} target="_blank" rel="noreferrer">See it in Asana</a>
            </div>
            <FeedbackForm store={store} id={f.id} closed={f.closed} canEdit={canEdit} />
          </div>
        </details>
      ))}
    </section>
  );
}
