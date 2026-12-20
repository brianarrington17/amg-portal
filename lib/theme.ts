import type { Store } from "./data";

/** Theme names match the [data-theme] blocks in globals.css (from the AMG brand guide). */
export type Theme = "amg" | "dq" | "boj" | "exxon";

export const THEME_OF: Record<Store["brand"], Theme> = { DQ: "dq", Bojangles: "boj", AEI: "exxon" };

export const BRAND_NAME: Record<Store["brand"], string> = { DQ: "Dairy Queen", Bojangles: "Bojangles", AEI: "AEI Food Stores" };

/** Store pages wear their franchisor's theme; a mix of brands stays on the AMG company theme. */
export function themeFor(stores: Pick<Store, "brand">[]): Theme {
  const brands = new Set(stores.map((s) => s.brand));
  return brands.size === 1 ? THEME_OF[[...brands][0]] : "amg";
}
