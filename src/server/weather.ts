import "server-only";

// Weather for the days of a trip, from the free Open-Meteo APIs (no key).
// Days within its 16-day forecast range use the forecast; days further out
// show last year's weather on the same dates, labeled "typical", so a trip
// booked months ahead still gets an idea of what to pack. Best effort: if the
// service is slow or down, the weather card is simply left out.

const FORECAST = "https://api.open-meteo.com/v1/forecast";
const ARCHIVE = "https://archive-api.open-meteo.com/v1/archive";
const TIMEOUT_MS = 3000;
const FORECAST_DAYS = 16;
const MAX_DAYS = 14;

export type WeatherDay = {
  date: string; // YYYY-MM-DD in the trip's time zone
  code: number; // WMO weather code
  highF: number;
  lowF: number;
  /** Chance of rain or snow (forecast) — null for typical days. */
  precipChance: number | null;
  /** Rain or snow that fell that day last year, inches (typical days). */
  precipInches: number | null;
  windMph: number | null;
  source: "forecast" | "typical";
};

export type TripWeather = { days: WeatherDay[]; hasTypical: boolean };

/** YYYY-MM-DD for an instant in a time zone. */
export function localDate(at: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(at);
}

export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

const lastYear = (date: string) => `${Number(date.slice(0, 4)) - 1}${date.slice(4)}`.replace(/-02-29$/, "-02-28");

/** The trip's calendar days (pickup day to return day), at most two weeks. */
export function tripDays(pickupAt: Date, returnAt: Date, timeZone: string): string[] {
  const first = localDate(pickupAt, timeZone);
  const last = localDate(returnAt, timeZone);
  const days: string[] = [];
  for (let d = first; d <= last && days.length < MAX_DAYS; d = addDays(d, 1)) days.push(d);
  return days;
}

type Daily = { time: string[]; weather_code: number[]; temperature_2m_max: number[]; temperature_2m_min: number[]; precipitation_probability_max?: (number | null)[]; precipitation_sum?: (number | null)[]; wind_speed_10m_max?: (number | null)[] };

async function daily(url: string, params: Record<string, string>): Promise<Daily | null> {
  try {
    const res = await fetch(`${url}?${new URLSearchParams(params)}`, { signal: AbortSignal.timeout(TIMEOUT_MS), next: { revalidate: 3 * 3600 } });
    if (!res.ok) return null;
    const data = (await res.json()) as { daily?: Daily };
    return data.daily?.time?.length ? data.daily : null;
  } catch {
    return null;
  }
}

const round = (n: number | null | undefined) => (typeof n === "number" ? Math.round(n) : null);

export async function tripWeather(point: { lat: number; lng: number }, pickupAt: Date, returnAt: Date, timeZone: string, now = new Date()): Promise<TripWeather | null> {
  const days = tripDays(pickupAt, returnAt, timeZone);
  if (!days.length) return null;
  const today = localDate(now, timeZone);
  const lastForecastDay = addDays(today, FORECAST_DAYS - 1);
  const forecastDays = days.filter((d) => d >= today && d <= lastForecastDay);
  const common = { latitude: point.lat.toFixed(4), longitude: point.lng.toFixed(4), timezone: timeZone, temperature_unit: "fahrenheit", wind_speed_unit: "mph", precipitation_unit: "inch" };

  // Last year's weather is fetched for the whole trip in parallel, so any day
  // the forecast cannot cover (too far out, or the forecast service is down)
  // still gets a "typical" day instead of nothing.
  const [forecast, archive] = await Promise.all([
    forecastDays.length
      ? daily(FORECAST, { ...common, daily: "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,wind_speed_10m_max", start_date: forecastDays[0], end_date: forecastDays.at(-1)! })
      : Promise.resolve(null),
    daily(ARCHIVE, { ...common, daily: "weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,wind_speed_10m_max", start_date: lastYear(days[0]), end_date: lastYear(days.at(-1)!) }),
  ]);

  const out: WeatherDay[] = [];
  for (const date of days) {
    const f = forecast && forecastDays.includes(date) ? forecast.time.indexOf(date) : -1;
    const fromForecast = f >= 0 && forecast!.temperature_2m_max[f] != null;
    const src = fromForecast ? forecast : archive;
    const i = fromForecast ? f : archive ? archive.time.indexOf(lastYear(date)) : -1;
    if (!src || i < 0 || src.temperature_2m_max[i] == null) continue;
    out.push({
      date,
      code: src.weather_code[i] ?? 0,
      highF: Math.round(src.temperature_2m_max[i]),
      lowF: Math.round(src.temperature_2m_min[i]),
      precipChance: fromForecast ? round(src.precipitation_probability_max?.[i]) : null,
      precipInches: fromForecast ? null : (src.precipitation_sum?.[i] ?? null),
      windMph: round(src.wind_speed_10m_max?.[i]),
      source: fromForecast ? "forecast" : "typical",
    });
  }
  return out.length ? { days: out, hasTypical: out.some((d) => d.source === "typical") } : null;
}

/** Plain words for a WMO weather code. */
export function describeWeather(code: number): { label: string; icon: "sun" | "partly" | "cloud" | "fog" | "drizzle" | "rain" | "snow" | "storm" } {
  if (code === 0) return { label: "Clear", icon: "sun" };
  if (code <= 2) return { label: "Partly cloudy", icon: "partly" };
  if (code === 3) return { label: "Cloudy", icon: "cloud" };
  if (code === 45 || code === 48) return { label: "Fog", icon: "fog" };
  if (code >= 51 && code <= 57) return { label: "Drizzle", icon: "drizzle" };
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) return { label: code >= 65 && code !== 80 ? "Heavy rain" : "Rain", icon: "rain" };
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return { label: "Snow", icon: "snow" };
  if (code >= 95) return { label: "Thunderstorms", icon: "storm" };
  return { label: "Mixed", icon: "cloud" };
}

/** A short packing/driving note for the trip, or null when nothing stands out. */
export function weatherAdvice(days: WeatherDay[]): string | null {
  const icons = days.map((d) => describeWeather(d.code).icon);
  if (icons.includes("snow")) return "Snow is possible: check road conditions and ask about chains or AWD.";
  if (icons.includes("storm")) return "Thunderstorms are possible: plan extra driving time.";
  if (icons.some((i) => i === "rain" || i === "drizzle") || days.some((d) => (d.precipChance ?? 0) >= 50)) return "Rain is likely on some days: bring a jacket and allow extra time at pickup.";
  if (days.some((d) => d.highF >= 95)) return "Hot days ahead: carry water and park in the shade.";
  if (days.some((d) => d.lowF <= 32)) return "Freezing nights: expect frost on the windshield in the morning.";
  return null;
}
