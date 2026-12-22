"use server";

import { revalidatePath } from "next/cache";
import { getSession } from "@/lib/session";
import { isYmd, niceDate, todayET, toNum } from "@/lib/format";
import { DENOMS, EXTRAS } from "@/lib/cash";

export type SaveState = { ok: boolean; message: string };

export async function saveCash(_prev: SaveState, formData: FormData): Promise<SaveState> {
  const { supabase, me, stores } = await getSession();
  if (me.role === "maintenance") return { ok: false, message: "Your login can't balance deposits." };
  const store = stores.find((s) => s.id === String(formData.get("store") ?? "") && s.brand === "DQ");
  const business_date = String(formData.get("date") ?? "");
  if (!store) return { ok: false, message: "Pick one of your stores." };
  if (!isYmd(business_date) || business_date > todayET()) return { ok: false, message: "Pick a day that has already started." };

  const row: Record<string, string | number | null> = {
    store_id: store.id,
    business_date,
    notes: String(formData.get("notes") ?? "").trim().slice(0, 1000) || null,
  };
  const bad: string[] = [];
  let entered = false;
  for (const d of DENOMS) {
    const n = toNum(formData.get(d.key));
    if (n != null) entered = true;
    if (n != null && (!Number.isInteger(n) || n > 100_000)) bad.push(d.label);
    row[d.key] = n ?? 0;
  }
  for (const f of [{ key: "checks", label: "Checks" }, ...EXTRAS]) {
    const n = toNum(formData.get(f.key));
    if (f.key === "checks" && n != null) entered = true;
    if (n != null && !(n < 1_000_000)) bad.push(f.label);
    row[f.key] = n ?? 0;
  }
  if (bad.length) return { ok: false, message: `Check: ${bad.join(", ")}.` };
  if (!entered) return { ok: false, message: "Enter the deposit count first." };

  const { error } = await supabase.from("cash_balance").upsert(row, { onConflict: "store_id,business_date" });
  if (error) return { ok: false, message: "Not saved. Try again, and if it keeps happening, tell Brian." };
  revalidatePath("/cash");
  return { ok: true, message: `Saved ${store.name} for ${niceDate(business_date)}.` };
}
