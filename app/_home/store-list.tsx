import Link from "next/link";
import { getSession } from "@/lib/session";
import { money, niceDate, todayET } from "@/lib/format";
import { loadFeedback } from "@/lib/feedback";
import { loadLanding } from "@/lib/landing";
import { THEME_OF, themeFor } from "@/lib/theme";
import { Nav } from "../nav";

/** Every location at a glance: checklist, flags with the manager's answers, and the week's sales. */
export async function StoreList() {
  const { supabase, me, stores } = await getSession();
  const [pages, feedback] = await Promise.all([loadLanding(supabase, stores), loadFeedback(stores)]);
  const admin = me.role === "company_admin";
  return (
    <div className="page" data-theme={themeFor(stores)}>
      <Nav me={me} active="stores" />
      <main className="wrap home">
        <div>
          <h1>{admin ? "Store Checklists" : "Your stores"} · {niceDate(todayET())}</h1>
          <p className="sub">{admin ? "Pick a store to see exactly what its manager sees." : "Pick a store to open its page."}</p>
        </div>
        {pages[0].noTables && <p className="card">Checklists and answers can&apos;t be saved yet. Their tables still need to be set up in Supabase (009_landing_page.sql).</p>}
        {pages.some((p) => p.failed) && <p className="card bad">Some store numbers could not be loaded. Refresh the page to try again.</p>}
        {feedback.status === "error" && <p className="card bad">Customer feedback could not be loaded from Asana. Refresh the page to try again.</p>}
        {admin && feedback.unmatched > 0 && <p className="card">{feedback.unmatched === 1 ? "1 open customer feedback in Asana has" : `${feedback.unmatched} open customer feedbacks in Asana have`} no store on it, so no manager can see it here. Add it to the store&apos;s project in Asana.</p>}
        <ul className="stores">
          {pages.map((p) => {
            const done = p.counted.filter((c) => c.done).length, open = p.flags.filter((f) => !f.answer).length;
            const waiting = (feedback.byStore.get(p.store.id) ?? []).filter((f) => !f.closed), oldest = waiting[0]?.daysOpen;
            return (
              <li key={p.store.id}>
                <div><h2><i className="dot" data-theme={THEME_OF[p.store.brand]} aria-hidden="true" />{p.store.name}</h2><span className="sub">{p.store.location}</span></div>
                <div><span className="sub">Checklist</span><b>{done} of {p.counted.length} done</b><div className="progress" aria-hidden="true"><i style={{ width: `${(done / p.counted.length) * 100}%` }} /></div></div>
                <div>
                  <span className="sub">This week</span>
                  {p.outlook.status === "ready" ? <><b>{money(p.outlook.weekToDate)} so far</b><span className="sub">{money(p.outlook.projectedWeek)} projected</span></> : <span>Sales coming soon</span>}
                </div>
                <Link className="goto" href={`/stores?store=${p.store.id}`}>{admin ? "View as" : "Open"}<span className="sr"> {p.store.name}</span></Link>
                {waiting.length > 0 && (
                  <p className="stores-fb"><Link href={`/stores?store=${p.store.id}#feedback`}>{waiting.length === 1 ? "1 customer feedback" : `${waiting.length} customer feedbacks`} to answer</Link>, {waiting.length > 1 && "oldest "}{oldest ? `open ${oldest} day${oldest > 1 ? "s" : ""}` : "came in today"}</p>
                )}
                {p.flags.length > 0 ? (
                  <details className="fold">
                    <summary>{p.flags.length === 1 ? "1 flag" : `${p.flags.length} flags`}, {!open ? "answered" : open === p.flags.length ? "not answered yet" : `${open} not answered yet`}</summary>
                    <ul className="past">
                      {p.flags.map((f) => <li key={`${f.key} ${f.date}`}><span className="sub">{f.category}</span><b>{f.title}</b>{f.answer ? <span>{[f.answer.reasons.join(", "), f.answer.note].filter(Boolean).join(": ")}</span> : <span className="miss">No answer yet</span>}</li>)}
                    </ul>
                  </details>
                ) : <p className="sub stores-none">{p.driveThruThrough || p.registerThrough || p.joltThrough ? "No flags today." : p.store.has_drive_thru ? "No recent reports." : "Flags coming soon."}</p>}
              </li>
            );
          })}
        </ul>
      </main>
    </div>
  );
}
