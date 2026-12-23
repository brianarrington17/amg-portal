import { cacheLife } from "next/cache";

/**
 * Store weather from the National Weather Service (api.weather.gov): free, no key, about 7 days out.
 * NWS asks only for a User-Agent. Results are shared by everyone and refreshed about every 30 minutes.
 * To switch to another source, replace forecastAt(): anything that returns a Forecast works for the rest of the app.
 */

export type WeatherIcon = "sun" | "partly" | "cloud" | "fog" | "wind" | "rain" | "storm" | "snow" | "ice";

export type DayWeather = {
  date: string;
  /** null once the day's daytime forecast has passed. */
  highF: number | null;
  lowF: number | null;
  precipPct: number | null;
  /** Forecast snow in inches. null when NWS gives no amount (it only does for the first few days). */
  snowIn: number | null;
  summary: string;
  icon: WeatherIcon;
};

export type Forecast = { days: DayWeather[]; updatedAt: string };

/** Town-level spots: the NWS grid is about 1.5 miles, so street addresses would not change the forecast. */
const ROCKY_MOUNT = "36.9976,-79.892";
const STORE_POINT: Record<string, string> = {
  dq17490: ROCKY_MOUNT,
  dq17599: ROCKY_MOUNT,
  boj516: ROCKY_MOUNT,
  boj649: ROCKY_MOUNT,
  aei: ROCKY_MOUNT,
  dq18968: "36.9229,-80.0134", // Ferrum
  dq19324: "36.586,-79.395", // Danville
  boj1031: "37.1815,-79.6173", // Moneta
};

type Period = {
  startTime: string;
  isDaytime: boolean;
  temperature: number;
  temperatureUnit: string;
  probabilityOfPrecipitation?: { value: number | null } | null;
  shortForecast: string;
};
type GridSeries = { uom?: string; values: { validTime: string; value: number | null }[] };

async function nws<T>(url: string): Promise<T> {
  const res = await fetch(url, {
    headers: { "User-Agent": "store-weather-forecast/1.0", Accept: "application/geo+json" },
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`Weather service answered ${res.status}`);
  return res.json() as Promise<T>;
}

export function iconFor(summary: string): WeatherIcon {
  const s = summary.toLowerCase();
  if (/thunder|t-storm/.test(s)) return "storm";
  if (/sleet|freezing|ice|wintry/.test(s)) return "ice";
  if (/snow|flurr|blizzard/.test(s)) return "snow";
  if (/rain|shower|drizzle/.test(s)) return "rain";
  if (/fog|haze|smoke/.test(s)) return "fog";
  if (/partly|mostly sunny|mostly clear/.test(s)) return "partly";
  if (/cloud|overcast/.test(s)) return "cloud";
  if (/wind|breezy|blustery/.test(s)) return "wind";
  return "sun";
}

const etDate = (iso: string) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(new Date(iso));

/** NWS 12-hour periods (day and night) folded into one row per calendar day. Exported for testing. */
export function foldPeriods(periods: Period[], snow: GridSeries | undefined): DayWeather[] {
  const snowMm = new Map<string, number>();
  for (const v of snow?.values ?? []) {
    if (v.value == null) continue;
    const d = etDate(v.validTime.split("/")[0]);
    snowMm.set(d, (snowMm.get(d) ?? 0) + v.value);
  }
  const days = new Map<string, DayWeather>();
  for (const p of periods) {
    const date = p.startTime.slice(0, 10); // NWS times carry the local offset
    const temp = p.temperatureUnit === "C" ? Math.round(p.temperature * 1.8 + 32) : p.temperature;
    const mm = snowMm.get(date);
    const d: DayWeather = days.get(date) ?? {
      date, highF: null, lowF: null, precipPct: null, snowIn: mm == null ? null : Math.round((mm / 25.4) * 10) / 10, summary: "", icon: "sun",
    };
    // The daytime half describes the day. The night half only fills in when the daytime half has passed.
    if (p.isDaytime || d.highF == null) {
      d.precipPct = p.probabilityOfPrecipitation?.value ?? null;
      d.summary = p.shortForecast;
      d.icon = iconFor(p.shortForecast);
      // "Partly Sunny then Slight Chance Light Rain" at 15% should not look like a rainy day.
      if ((d.precipPct ?? 100) < 30 && ["rain", "storm", "snow", "ice"].includes(d.icon)) {
        const start = iconFor(p.shortForecast.split(/ then /i)[0]);
        d.icon = ["rain", "storm", "snow", "ice"].includes(start) ? "cloud" : start;
      }
    }
    if (p.isDaytime) d.highF = temp;
    else d.lowF = temp;
    days.set(date, d);
  }
  return [...days.values()].sort((a, b) => a.date.localeCompare(b.date));
}

async function forecastAt(point: string): Promise<Forecast> {
  "use cache: remote";
  cacheLife({ stale: 300, revalidate: 1800, expire: 21600 });
  // Failures throw, so a bad answer is never cached.
  const { properties: at } = await nws<{ properties: { forecast: string; forecastGridData: string } }>(`https://api.weather.gov/points/${point}`);
  const [fc, grid] = await Promise.all([
    nws<{ properties: { updateTime?: string; generatedAt?: string; periods: Period[] } }>(at.forecast),
    // Snow amounts are a bonus: without them the wording of the forecast is used.
    nws<{ properties: { snowfallAmount?: GridSeries } }>(at.forecastGridData).catch(() => null),
  ]);
  return {
    days: foldPeriods(fc.properties.periods, grid?.properties.snowfallAmount),
    updatedAt: fc.properties.updateTime ?? fc.properties.generatedAt ?? new Date().toISOString(),
  };
}

/** Forecast per store id. A store maps to null when the weather service could not be reached. */
export async function getForecasts(storeIds: string[]): Promise<Map<string, Forecast | null>> {
  const points = [...new Set(storeIds.map((id) => STORE_POINT[id]).filter(Boolean))];
  const got = new Map(
    await Promise.all(points.map(async (p) => [p, await forecastAt(p).catch(() => null)] as const)),
  );
  return new Map(storeIds.map((id) => [id, got.get(STORE_POINT[id]) ?? null]));
}
