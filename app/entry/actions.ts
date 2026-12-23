"use server";

import { revalidatePath } from "next/cache";
import { getSession } from "@/lib/session";
import { isYmd, todayET, toNum, toSec } from "@/lib/format";

export type SaveState = { ok: boolean; message: string; at?: number };

export async function saveDay(_prev: SaveState, formData: FormData): Promise<SaveState> {
  const { supabase, me, stores } = await getSession();
  if (me.role === "maintenance") return { ok: false, message: "Your login can't log drive-thru numbers." };

  const store_id = String(formData.get("store") ?? "");
  const business_date = String(formData.get("date") ?? "");
  const store = stores.find((s) => s.id === store_id && s.has_drive_thru);
  if (!store) return { ok: false, message: "Pick one of your stores." };
  if (!isYmd(business_date)) return { ok: false, message: "Pick a date." };
  if (business_date > todayET()) return { ok: false, message: "That date is in the future." };

  const row = {
    store_id,
    business_date,
    cars: toNum(formData.get("cars")),
    dt_sales: toNum(formData.get("sales")),
    total_sec: toSec(formData.get("total")),
    window_sec: toSec(formData.get("window")),
    menu_sec: toSec(formData.get("menu")),
    cars_over_goal: toNum(formData.get("over")),
    notes: String(formData.get("notes") ?? "").trim().slice(0, 1000) || null,
  };
  const labels: [keyof typeof row, string][] = [
    ["cars", "Cars"], ["dt_sales", "Sales"], ["total_sec", "Total time"],
    ["window_sec", "Window time"], ["menu_sec", "Menu board time"], ["cars_over_goal", "Cars over goal"],
  ];
  const bad = labels.filter(([k]) => Number.isNaN(row[k] as number)).map(([, l]) => l);
  if (bad.length) return { ok: false, message: `Check: ${bad.join(", ")}. Times are m:ss, like 3:45.` };
  if (row.cars == null || row.total_sec == null) return { ok: false, message: "Cars and average total time are required." };
  if (!Number.isInteger(row.cars) || (row.cars_over_goal != null && !Number.isInteger(row.cars_over_goal)))
    return { ok: false, message: "Car counts must be whole numbers." };
  if (row.cars_over_goal != null && row.cars_over_goal > row.cars)
    return { ok: false, message: "Cars over goal can't be more than total cars." };

  const { error } = await supabase.from("drive_thru_daily").upsert(row, { onConflict: "store_id,business_date" });
  if (error) return { ok: false, message: "Not saved. Your login may not have access to this store." };
  revalidatePath("/drive-thru");
  revalidatePath("/entry");
  return { ok: true, message: `Saved ${store.name} for ${business_date}.`, at: Date.now() };
}
