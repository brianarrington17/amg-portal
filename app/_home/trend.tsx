import { niceDate } from "@/lib/format";
import type { Figures } from "@/lib/scorecard";

const day = (d: string) => niceDate(d, { month: "short", day: "numeric" });
const W = 340, H = 104, PAD = 8;

type Point = { start: string; reports: number; f: Figures };

/** One line per year: this year in the brand color, last year gray, two years back dashed gold. Point at a week to read it. */
export function Trend({ weeks, years, label, show }: { weeks: Point[]; years: string[]; label: string; show: (n: number) => string }) {
  // A week missing any of its reports is left off that year's line, so a gap never looks like low sales.
  const lines = years.map((_, y) => weeks.map((w) => (y === 0 ? (w.reports ? w.f.now : null) : w.reports && w.f.past[y - 1].reports === w.reports ? w.f.past[y - 1].then : null)));
  const all = lines.flat().filter((n): n is number => n != null);
  if (weeks.length < 2 || !all.length) return <p className="sub">The trend needs a few weeks of reports.</p>;
  const lo = Math.min(...all), hi = Math.max(...all), step = (W - PAD * 2) / (weeks.length - 1), last = weeks.length - 1;
  const x = (i: number) => PAD + i * step;
  const y = (n: number) => H - PAD - ((n - lo) / (hi - lo || 1)) * (H - PAD * 2);
  const path = (list: (number | null)[]) => list.map((n, i) => (n == null ? "" : `${i && list[i - 1] != null ? "L" : "M"}${x(i).toFixed(1)} ${y(n).toFixed(1)}`)).join("");
  return (
    <>
      <svg className="trendline" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${label}, last ${weeks.length} finished weeks, ${years.join(", ")}. Every week is listed under Week by week.`}>
        {[...lines].map((l, i) => <path key={years[i]} className={`l${i}`} d={path(l)} />).reverse()}
        {lines[0][last] != null && <circle cx={x(last)} cy={y(lines[0][last])} r="4.5" />}
        {weeks.map((w, i) => (
          <g key={w.start} className="hit">
            <rect x={x(i) - step / 2} y="0" width={step} height={H} />
            <line x1={x(i)} x2={x(i)} y1="2" y2={H - 2} />
            <title>{[`Week of ${day(w.start)}`, ...years.map((yr, k) => `${yr}: ${lines[k][i] == null ? "not complete" : show(lines[k][i])}`)].join("\n")}</title>
          </g>
        ))}
      </svg>
      <div className="sc-ends" aria-hidden="true"><span>Week of {day(weeks[0].start)}</span><span>{day(weeks[last].start)}</span></div>
    </>
  );
}
