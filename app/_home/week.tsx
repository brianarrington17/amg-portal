"use client";

import { useState } from "react";
import type { WeatherIcon } from "@/lib/weather";
import { WeatherMark } from "./weather-mark";

export type WeekDay = {
  date: string; name: string; full: string; today: boolean;
  weather: { icon: WeatherIcon; summary: string; high: string; low: string; rain: string } | null;
  /** 0 to 100, share of the week's biggest day. null hides the bar. */
  bar: number | null; solid: boolean; amount: string | null; detail: string;
};

/** Seven days side by side; tap one to read it in words. */
export function Week({ days }: { days: WeekDay[] }) {
  const [pick, setPick] = useState(() => Math.max(0, days.findIndex((d) => d.today)));
  const day = days[pick];
  return (
    <div className="wk">
      <div className="wk-days">
        {days.map((d, i) => (
          <button type="button" key={d.date} className="wk-day" aria-pressed={i === pick} onClick={() => setPick(i)}>
            <b>{d.today ? "Today" : d.name}</b>
            {d.weather ? (
              <span className="wk-wx"><WeatherMark icon={d.weather.icon} label={d.weather.summary} /><span className="wk-hi">{d.weather.high}</span><span>{d.weather.low}</span><span>{d.weather.rain}<em> rain</em></span></span>
            ) : <span className="wk-wx">{i < days.findIndex((x) => x.today) ? "Done" : "–"}</span>}
            {d.amount != null && <><span className="wk-col">{d.bar ? <i className={d.solid ? undefined : "est"} style={{ height: `${d.bar}%` }} /> : null}</span><span className="wk-amt">{d.amount}</span></>}
          </button>
        ))}
      </div>
      <p className="wk-detail" aria-live="polite"><strong>{day.full}.</strong> {day.detail}</p>
    </div>
  );
}
