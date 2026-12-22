/** Daily cash balancing: the math of the "Audit Sheet" workbook, fed by the register reports. */

export const DENOMS = [
  { key: "b100", cents: 10000, label: "$100" },
  { key: "b50", cents: 5000, label: "$50" },
  { key: "b20", cents: 2000, label: "$20" },
  { key: "b10", cents: 1000, label: "$10" },
  { key: "b5", cents: 500, label: "$5" },
  { key: "b1", cents: 100, label: "$1" },
  { key: "c25", cents: 25, label: "Quarters" },
  { key: "c10", cents: 10, label: "Dimes" },
  { key: "c05", cents: 5, label: "Nickels" },
  { key: "c01", cents: 1, label: "Pennies" },
] as const;
export type DenomKey = (typeof DENOMS)[number]["key"];

/** Cash the register can't know about. Labels follow the Audit Sheet. */
export const EXTRAS = [
  { key: "paid_mdse", label: "Paid out: merchandise" },
  { key: "paid_supply", label: "Paid out: supply" },
  { key: "paid_other", label: "Paid out: other" },
  { key: "charge_accounts", label: "Charge accounts" },
] as const;
export type ExtraKey = (typeof EXTRAS)[number]["key"];

export type CashRow = Record<DenomKey | ExtraKey, number> & {
  store_id: string;
  business_date: string;
  checks: number;
  deposit: number;
  notes: string | null;
  updated_at: string;
};
export const CASH_COLUMNS = ["store_id", "business_date", ...DENOMS.map((d) => d.key), "checks", "deposit", ...EXTRAS.map((e) => e.key), "notes", "updated_at"].join(",");

export type SalesDay = {
  store_id: string;
  business_date: string;
  net_sales: number;
  tax: number | null;
  donation_total: number | null;
  non_revenue_items: number | null;
  gift_card_issue_amount: number | null;
  gift_card_reload_amount: number | null;
  paid_out: number | null;
};
export const SALES_COLUMNS = "store_id,business_date,net_sales,tax,donation_total,non_revenue_items,gift_card_issue_amount,gift_card_reload_amount,paid_out";

export type DetailRow = { store_id: string; business_date: string; section: string; name: string; quantity: number | null; total: number | null };

/** Discounts to watch, by the register's own names. The Audit Sheet's "Employee Meals" line is the 100% one only. */
export const DISCOUNTS = [
  { group: "Meal discounts", name: "Employee 100%", label: "Corporate meals (100% off)" },
  { group: "Meal discounts", name: "Employee 50%", label: "Employee meals (50% off)" },
  { group: "Comps and typed-in discounts", name: "Order Comp", label: "Order comp" },
  { group: "Comps and typed-in discounts", name: "Item Comp", label: "Item comp" },
  { group: "Comps and typed-in discounts", name: "$ Discount", label: "$ Discount" },
] as const;
export const DISCOUNT_GROUPS = [...new Set(DISCOUNTS.map((d) => d.group))];

export type Line = { label: string; amount: number; note?: string };
export type Register = {
  /** Lines that put cash in the deposit, starting with Report Sales. */
  plus: Line[];
  /** Lines paid some other way, or already taken out of the drawer. */
  minus: Line[];
  /** What the deposit should be before anything entered by hand. */
  expected: number;
  counts: { label: string; n: number }[];
  /** Same order as DISCOUNTS. */
  discounts: { used: number; amount: number }[];
};

export const round2 = (n: number) => Math.round(n * 100 + (n < 0 ? -1e-6 : 1e-6)) / 100;
const v = (n: number | null | undefined) => Number(n ?? 0);

/** One store-day of register data as Audit Sheet lines. */
export function registerDay(s: SalesDay, detail: DetailRow[]): Register {
  const tenders = detail.filter((r) => r.section === "Tenders");
  const used = new Set<DetailRow>();
  const take = (test: (name: string) => boolean) =>
    tenders.reduce((sum, r) => {
      if (used.has(r) || !test(r.name)) return sum;
      used.add(r);
      return sum + v(r.total);
    }, 0);

  take((n) => n === "Cash"); // the cash itself is what we are checking
  const mobile = take((n) => n.startsWith("OLO"));
  const cards = take((n) => ["Visa", "MasterCard", "Discover", "American Express"].includes(n));
  const gift = take((n) => /^gift/i.test(n));
  const grubhub = take((n) => /grub/i.test(n));
  const doordash = take((n) => /doordash/i.test(n));
  const uber = take((n) => /uber/i.test(n));
  const otherNames = tenders.filter((r) => !used.has(r) && v(r.total) !== 0).map((r) => r.name);
  const other = take(() => true);

  const salesTax = detail.filter((r) => r.section === "Taxes" && r.name === "Sales Tax").reduce((a, r) => a + v(r.total), 0);
  // Donations are reported on their own; what is left of non-revenue items is tips and delivery fees.
  // Cash rounding can leave it a few cents below zero.
  const fees = Math.max(0, v(s.non_revenue_items) - v(s.donation_total));

  const plus: Line[] = [
    { label: "Report sales", amount: v(s.net_sales) },
    { label: "Sales tax", amount: salesTax },
    { label: "Meals tax", amount: v(s.tax) - salesTax },
    { label: "Charity total", amount: v(s.donation_total) },
    { label: "Activated gift cards", amount: v(s.gift_card_issue_amount) + v(s.gift_card_reload_amount) },
    { label: "Tips & delivery fee", amount: fees },
  ];
  const minus: Line[] = [
    { label: "Credit cards", amount: cards },
    { label: "Mobile ordering", amount: mobile },
    { label: "Redeemed gift cards", amount: gift },
    { label: "DoorDash", amount: doordash },
    { label: "Uber Eats", amount: uber },
    { label: "Grubhub", amount: grubhub },
    ...(otherNames.length ? [{ label: "Other tenders", amount: other, note: otherNames.join(", ") }] : []),
    { label: "Paid outs rung on the register", amount: v(s.paid_out) },
  ].map((l) => ({ ...l, amount: round2(l.amount) }));
  for (const l of plus) l.amount = round2(l.amount);

  const sum = (ls: Line[]) => ls.reduce((a, l) => a + l.amount, 0);
  const dest = (test: (name: string) => boolean) =>
    detail.filter((r) => r.section === "Destinations" && test(r.name)).reduce((a, r) => a + v(r.quantity), 0);
  const isMobile = (n: string) => /^(mobile|web)/i.test(n);
  const isDelivery = (n: string) => /doordash|uber|grub|postmates/i.test(n);
  return {
    plus,
    minus,
    expected: round2(sum(plus) - sum(minus)),
    counts: [
      { label: "Drive thru", n: dest((n) => n === "Drive Thru") },
      { label: "Inside", n: dest((n) => n !== "Drive Thru" && !isMobile(n) && !isDelivery(n)) },
      { label: "Mobile", n: dest(isMobile) },
      { label: "Delivery", n: dest(isDelivery) },
    ],
    discounts: DISCOUNTS.map((m) => {
      const rows = detail.filter((r) => r.section === "Discounts" && r.name === m.name);
      return { used: rows.reduce((a, r) => a + v(r.quantity), 0), amount: round2(rows.reduce((a, r) => a + v(r.total), 0)) };
    }),
  };
}

export const extrasTotal = (c: Record<ExtraKey, number>) => EXTRAS.reduce((a, e) => a + v(c[e.key]), 0);

/** Same result as the Audit Sheet's "Variances" row: positive is over, negative is short. */
export const variance = (deposit: number, expected: number, extras: number) => round2(deposit + extras - expected);

export const usd = (n: number) => (n < 0 ? "-$" : "$") + Math.abs(n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const overShort = (n: number) => (n === 0 ? "Balanced" : `${n > 0 ? "Over" : "Short"} ${usd(Math.abs(n))}`);

/** Monday of the week the day falls in; Audit Sheet weeks run Monday to Sunday. */
export function weekStart(ymd: string) {
  const d = new Date(ymd + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}
