import type { ReactNode } from "react";
import type { WeatherIcon } from "@/lib/weather";

const SUN = (
  <>
    <circle cx="17" cy="17" r="8" fill="#F2A93B" />
    <path d="M17 2v3M17 29v3M2 17h3M29 17h3M6.5 6.5l2 2M25.5 25.5l2 2M27.5 6.5l-2 2M8.5 25.5l-2 2" stroke="#F2A93B" strokeWidth="2.5" strokeLinecap="round" />
  </>
);
const cloud = (fill: string, y = 0) => (
  <g fill={fill} transform={`translate(0 ${y})`}><circle cx="12" cy="19" r="6" /><circle cx="20" cy="15" r="8" /><circle cx="26" cy="20" r="5" /><rect x="8" y="18" width="20" height="7" rx="3.5" /></g>
);
const under = (d: string, stroke: string) => <path d={d} stroke={stroke} strokeWidth="2.5" strokeLinecap="round" fill="none" />;

const MARK: Record<WeatherIcon, ReactNode> = {
  sun: SUN,
  partly: <><g transform="translate(8 -4) scale(.8)">{SUN}</g>{cloud("#AEB6C4", 3)}</>,
  cloud: cloud("#9099A8"),
  fog: <>{cloud("#AEB6C4", -5)}{under("M7 25h20M10 30h14", "#9099A8")}</>,
  wind: under("M4 12h16a4 4 0 1 0-4-4M4 18h22a4 4 0 1 1-4 4M4 24h10", "#7D8798"),
  rain: <>{cloud("#7D8798", -5)}{under("M12 24l-2 6M19 24l-2 6M26 24l-2 6", "#2F7FD8")}</>,
  storm: <>{cloud("#5E6778", -5)}<path d="M18 21l-5 7h4l-2 6 7-8h-4l3-5z" fill="#F2A93B" /></>,
  snow: <>{cloud("#9099A8", -5)}{under("M11 26v0M18 26v0M25 26v0M14 31v0M21 31v0", "#6FA8DC")}</>,
  ice: <>{cloud("#7D8798", -5)}{under("M12 24l-2 6M26 24l-2 6", "#2F7FD8")}{under("M19 26v0M17 31v0", "#6FA8DC")}</>,
};

export function WeatherMark({ icon, label }: { icon: WeatherIcon; label: string }) {
  return <svg viewBox="0 0 34 34" role="img" aria-label={label}>{MARK[icon]}</svg>;
}
