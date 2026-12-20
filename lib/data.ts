export type Role = "company_admin" | "multi_unit_leader" | "general_manager" | "assistant_manager" | "maintenance";

export type Store = { id: string; name: string; brand: "DQ" | "Bojangles" | "AEI"; location: string; has_drive_thru: boolean };

export type Entry = {
  store_id: string;
  business_date: string;
  cars: number;
  total_sec: number;
  window_sec: number | null;
  menu_sec: number | null;
  cars_over_goal: number | null;
  dt_sales: number | null;
  notes: string | null;
  entered_by: string | null;
  updated_at: string;
};

export type Goal = { brand: "DQ" | "Bojangles"; total_sec: number; window_sec: number; menu_sec: number };

export const ROLE_LABEL: Record<Role, string> = {
  company_admin: "Company",
  multi_unit_leader: "Multi-unit leader",
  general_manager: "General Manager",
  assistant_manager: "Assistant Manager",
  maintenance: "Maintenance",
};

/** Car-weighted averages and totals across entries. */
export function aggregate(list: Entry[]) {
  const cars = list.reduce((a, e) => a + (e.cars || 0), 0);
  const w = (k: "total_sec" | "window_sec" | "menu_sec") => {
    let s = 0, n = 0;
    for (const e of list) if (e[k] != null && e.cars) { s += Number(e[k]) * e.cars; n += e.cars; }
    return n ? s / n : null;
  };
  const sum = (k: "dt_sales" | "cars_over_goal") =>
    list.some((e) => e[k] != null) ? list.reduce((a, e) => a + Number(e[k] ?? 0), 0) : null;
  return { cars, total: w("total_sec"), win: w("window_sec"), menu: w("menu_sec"), sales: sum("dt_sales"), over: sum("cars_over_goal") };
}
