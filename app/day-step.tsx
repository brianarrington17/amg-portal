import Link from "next/link";
import { addDays, niceDate } from "@/lib/format";

/** Date box with previous/next day arrows. `href` builds the link for a given day. */
export function DayStep({ day, today, href }: { day: string; today: string; href: (d: string) => string }) {
  const prev = addDays(day, -1);
  const next = addDays(day, 1);
  return (
    <div className="day-step">
      <Link className="step" href={href(prev)} aria-label={`Previous day, ${niceDate(prev)}`}>‹</Link>
      <label>Day<input type="date" name="date" defaultValue={day} max={today} /></label>
      {day < today ? (
        <Link className="step" href={href(next)} aria-label={`Next day, ${niceDate(next)}`}>›</Link>
      ) : (
        <span className="step off" aria-hidden="true">›</span>
      )}
    </div>
  );
}
