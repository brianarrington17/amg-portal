/**
 * Labor matrix: weekly sales, rounded to the nearest $100, look up that week's hours.
 * From the "2025 - Labor Matrix" worksheets (v05.05.2025; DQ #19324 is v10.27.2025). Credited hours are not included.
 */

/** First sales step, its hours, then runs of [hours added per extra $100, how many steps]. */
type Sheet = { from: number; hours: number; steps: [number, number][] };
const SHEETS: Record<string, Sheet> = {
  dq17490: { from: 16500, hours: 450, steps: [[0, 105], [-0.5, 1], [1.5, 358]] },
  dq17599: { from: 16500, hours: 450, steps: [[0, 119], [1.5, 341]] },
  dq18968: { from: 14000, hours: 450, steps: [[0, 106], [1.5, 121]] },
  dq19324: { from: 6000, hours: 190, steps: [[0, 67], [25, 1], [1.5, 406]] },
  boj516: { from: 30000, hours: 600, steps: [[0, 68], [-0.5, 1], [1.5, 388]] },
  boj649: { from: 50000, hours: 762, steps: [[1.5, 459]] },
  boj1031: { from: 40000, hours: 655, steps: [[1.5, 489]] },
};

/** null when the store has no worksheet. Sales outside the sheet use its first or last row. */
export function matrixHours(storeId: string, weekSales: number): number | null {
  const sheet = SHEETS[storeId];
  if (!sheet) return null;
  let left = Math.max(0, Math.round(weekSales / 100) - sheet.from / 100);
  let hours = sheet.hours;
  for (const [add, count] of sheet.steps) {
    const n = Math.min(left, count);
    hours += add * n;
    left -= n;
  }
  return hours;
}
