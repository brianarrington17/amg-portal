import { getSession } from "@/lib/session";
import { addDays, isYmd, todayET } from "@/lib/format";
import type { Entry } from "@/lib/data";
import { Nav } from "../nav";
import { EntryForm } from "./form";

export default async function EntryPage({ searchParams }: PageProps<"/entry">) {
  const { supabase, me, stores } = await getSession();
  const sp = await searchParams;
  const today = todayET();
  const dtStores = stores.filter((s) => s.has_drive_thru);
  const { data } = await supabase
    .from("drive_thru_daily")
    .select("store_id,business_date,cars,total_sec,window_sec,menu_sec,cars_over_goal,dt_sales,notes,entered_by,updated_at")
    .gte("business_date", addDays(today, -45))
    .in("store_id", dtStores.map((s) => s.id));
  const store = typeof sp.store === "string" && dtStores.some((s) => s.id === sp.store) ? sp.store : undefined;
  const date = isYmd(sp.date) && sp.date <= today ? sp.date : undefined;
  return (
    <>
      <Nav me={me} active="entry" />
      <main className="wrap narrow">
        <h1>Log a day</h1>
        <p className="sub">One entry per store per day. Saving again for the same store and date updates it. Times as m:ss.</p>
        {dtStores.length === 0 || me.role === "maintenance" ? (
          <p className="card">Your login doesn&apos;t have a drive-thru store to log. Ask the Support Center if that&apos;s wrong.</p>
        ) : (
          <EntryForm stores={dtStores} entries={(data ?? []) as Entry[]} today={today} initialStore={store} initialDate={date} />
        )}
      </main>
    </>
  );
}
