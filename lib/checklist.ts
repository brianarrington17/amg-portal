import type { Store } from "@/lib/data";

/**
 * The daily checklist on each location's landing page.
 * To add an item, add a line here. Give it a `go` link once there is a page where the work gets done;
 * until then it shows "Page coming soon" and can still be ticked. Keep an item's id once it is in use.
 */

export type CheckItem = {
  id: string;
  title: string;
  hint?: string;
  /** Where the work gets done: a portal page, or "#section" on the landing page. */
  go?: { label: string; href: (store: string, yesterday: string) => string };
  /** Ticks itself from saved data instead of by hand. */
  auto?: "cash" | "flags";
};

const DRIVE_THRU: CheckItem = {
  id: "drive_thru", title: "Go over yesterday's drive-thru times", hint: "See which part of the day ran slow before today starts.",
  go: { label: "Open Daypart Data", href: (s, d) => `/daypart?store=${s}&date=${d}` },
};
const FLAGS: CheckItem = { id: "flags", title: "Answer your flags", auto: "flags", go: { label: "See what needs you", href: () => "#flags" } };
const JOLT = { label: "Open Jolt", href: () => "https://app.joltup.com" };
const TEMPS: CheckItem = { id: "temp_log", title: "Finish temperature logs and Pride Guides in Jolt", hint: "The next morning this page shows any that were missed, out of range or rushed.", go: JOLT };
const WASTE: CheckItem = { id: "waste", title: "Record waste", hint: "Keep using the waste sheet for now." };
const AUDIT_SHEET: CheckItem = { id: "cash", title: "Balance yesterday's cash", hint: "Keep using the Audit Sheet until this store's register reports are connected." };

/** Dairy Queen and Bojangles run the same list; Bojangles gets its links as its register reports come in. */
export const DAILY: Record<Store["brand"], CheckItem[]> = {
  DQ: [
    {
      id: "cash", title: "Balance yesterday's cash", hint: "Count the deposit. This checks itself off once the count is saved.", auto: "cash",
      go: { label: "Open Cash Balancing", href: (s, d) => `/cash?store=${s}&date=${d}` },
    },
    DRIVE_THRU,
    FLAGS,
    { id: "week_ahead", title: "Check today's projection and weather", hint: "Make sure the crew fits the day.", go: { label: "See the week ahead", href: () => "#week" } },
    TEMPS,
    WASTE,
  ],
  Bojangles: [
    AUDIT_SHEET,
    DRIVE_THRU,
    FLAGS,
    { id: "week_ahead", title: "Check today's weather", hint: "Make sure the crew fits the day.", go: { label: "See the week ahead", href: () => "#week" } },
    TEMPS,
    WASTE,
  ],
  AEI: [
    AUDIT_SHEET,
    FLAGS,
    { id: "pride_stride", title: "Finish the AM and PM Pride Stride in Jolt", hint: "The next morning this page shows any that were missed or rushed.", go: JOLT },
    { id: "cigarettes", title: "Count cigarettes each shift", hint: "Keep using the count sheet for now." },
    { id: "lotto", title: "Print and staple lotto activation slips", hint: "They go in the colored envelope by day." },
  ],
};

const RESTAURANT_WEEK: CheckItem[] = [
  { id: "mon_inventory", title: "Take inventory and place orders" },
  { id: "mon_audit", title: "Finish the weekly audit summary" },
  { id: "mon_deposits", title: "Match the 7 night deposits to the bank receipts" },
  { id: "mon_timecards", title: "Review last week's timecards for payroll" },
];

/** Added to the list on Mondays, and kept in reach for the rest of the week. */
export const MONDAY: Record<Store["brand"], CheckItem[]> = {
  DQ: RESTAURANT_WEEK,
  Bojangles: RESTAURANT_WEEK,
  AEI: [
    { id: "mon_envelope", title: "Turn in check stubs, lotto slips and cigarette count sheets" },
    { id: "mon_invoices", title: "Enter all invoices and turn them in" },
    { id: "mon_timecards", title: "Pull and save time cards" },
    { id: "mon_accounts", title: "Pull and save the local accounts report" },
  ],
};
