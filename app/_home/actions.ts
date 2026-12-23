"use server";

import { refresh } from "next/cache";
import { getSession } from "@/lib/session";
import { todayET } from "@/lib/format";
import { DAILY, MONDAY } from "@/lib/checklist";
import { canRunStore, checkDate, storeFlags } from "@/lib/landing";

export type Result = { ok: boolean; message: string };
const FAILED: Result = { ok: false, message: "Not saved. Try again, and if it keeps happening, tell Brian." };

async function managed(storeId: string) {
  const { supabase, me, stores } = await getSession();
  const store = canRunStore(me) ? stores.find((s) => s.id === storeId) : undefined;
  return { supabase, me, store };
}

export async function setCheck(storeId: string, itemId: string, date: string, done: boolean): Promise<Result> {
  const { supabase, me, store } = await managed(String(storeId));
  if (!store) return { ok: false, message: "This view can't change the checklist." };
  const item = [...DAILY[store.brand], ...MONDAY[store.brand]].find((i) => i.id === itemId && !i.auto);
  if (!item) return FAILED;
  const today = checkDate(item, todayET());
  if (date !== today) {
    refresh();
    return { ok: false, message: "A new day has started, so the list is fresh. Check it off again." };
  }
  const table = supabase.from("daily_checks");
  const { error } = done
    ? await table.upsert({ store_id: store.id, check_date: today, item: item.id, done_by: me.id }, { onConflict: "store_id,check_date,item", ignoreDuplicates: true })
    : await table.delete().eq("store_id", store.id).eq("check_date", today).eq("item", item.id);
  if (error) return FAILED;
  refresh();
  return { ok: true, message: "" };
}

export async function saveAnswer(_prev: Result, form: FormData): Promise<Result> {
  const { supabase, store } = await managed(String(form.get("store") ?? ""));
  if (!store) return { ok: false, message: "This view can't answer flags." };
  // Look the flag up again, so what is stored is what the numbers say and not what the browser sent.
  const { flags } = await storeFlags(supabase, store);
  const flag = flags.find((f) => f.key === form.get("key") && f.date === form.get("date"));
  if (!flag) {
    refresh();
    return { ok: false, message: "New reports came in and this flag has cleared." };
  }
  const picked = form.getAll("reason");
  const reasons = flag.reasons.filter((r) => picked.includes(r));
  const note = String(form.get("note") ?? "").trim().slice(0, 1000) || null;
  if (!reasons.length && !note) return { ok: false, message: "Tap a reason or add a note first." };
  const { error } = await supabase.from("flag_answers").upsert(
    { store_id: store.id, flag_key: flag.key, flag_date: flag.date, category: flag.category, title: flag.title, figures: `${flag.figure}, ${flag.usual}`, reasons, note },
    { onConflict: "store_id,flag_key,flag_date" },
  );
  if (error) return FAILED;
  refresh();
  return { ok: true, message: "Saved." };
}
