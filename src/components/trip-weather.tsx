import { Cloud, CloudDrizzle, CloudFog, CloudLightning, CloudRain, CloudSnow, CloudSun, Droplets, Sun, Wind } from "lucide-react";
import { cardCls } from "@/components/ui";
import { describeWeather, tripWeather, weatherAdvice } from "@/server/weather";

const ICONS = { sun: Sun, partly: CloudSun, cloud: Cloud, fog: CloudFog, drizzle: CloudDrizzle, rain: CloudRain, snow: CloudSnow, storm: CloudLightning };

const dayLabel = (date: string) => {
  const d = new Date(`${date}T12:00:00Z`);
  return { weekday: d.toLocaleDateString("en-US", { weekday: "short", timeZone: "UTC" }), day: d.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" }) };
};

/**
 * Weather for each day of the trip at the pickup place. Loads on its own
 * (wrap it in <Suspense>) and renders nothing if the weather service is down.
 */
export async function TripWeather({
  point,
  pickupAt,
  returnAt,
  timeZone,
  placeLabel,
  compact = false,
}: {
  point: { lat: number; lng: number };
  pickupAt: Date | string;
  returnAt: Date | string;
  timeZone: string;
  placeLabel: string;
  compact?: boolean;
}) {
  const weather = await tripWeather(point, new Date(pickupAt), new Date(returnAt), timeZone);
  if (!weather) return null;
  const advice = weatherAdvice(weather.days);
  const highs = weather.days.map((d) => d.highF);
  const lows = weather.days.map((d) => d.lowF);

  return (
    <section className={`${cardCls} ${compact ? "p-4" : "p-5 sm:p-6"}`} aria-labelledby="weather-heading" data-testid="trip-weather">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="weather-heading" className={compact ? "text-lg font-semibold text-gray-900" : "text-2xl"}>Weather for your trip</h2>
        <p className="text-sm text-gray-600">{placeLabel} · {Math.min(...lows)}° to {Math.max(...highs)}°F</p>
      </div>
      <ol className="-mx-1 mt-3 flex gap-2 overflow-x-auto px-1 pb-1" aria-label="Daily weather">
        {weather.days.map((d) => {
          const w = describeWeather(d.code);
          const Icon = ICONS[w.icon];
          const { weekday, day } = dayLabel(d.date);
          return (
            <li key={d.date} className="flex min-w-[5.5rem] flex-1 flex-col items-center gap-1 rounded-2xl bg-gray-50 px-2 py-3 text-center" data-testid="weather-day" data-source={d.source}>
              <span className="text-xs font-medium text-gray-900">{weekday}</span>
              <span className="text-[0.7rem] text-gray-500">{day}{d.source === "typical" ? " · typical" : ""}</span>
              <Icon className="my-1 size-6 text-accent" aria-hidden />
              <span className="sr-only">{w.label}.</span>
              <span className="text-sm tabular-nums text-gray-900"><span className="font-semibold">{d.highF}°</span> <span className="text-gray-500">{d.lowF}°</span></span>
              {d.precipChance !== null ? (
                <span className="flex items-center gap-0.5 text-[0.7rem] text-gray-600"><Droplets className="size-3" aria-hidden />{d.precipChance}%</span>
              ) : d.precipInches ? (
                <span className="flex items-center gap-0.5 text-[0.7rem] text-gray-600"><Droplets className="size-3" aria-hidden />{d.precipInches.toFixed(2)}″</span>
              ) : null}
              {!compact && d.windMph !== null && d.windMph >= 15 && <span className="flex items-center gap-0.5 text-[0.7rem] text-gray-600"><Wind className="size-3" aria-hidden />{d.windMph} mph</span>}
            </li>
          );
        })}
      </ol>
      {advice && <p className="mt-3 text-sm text-gray-700">{advice}</p>}
      <p className="mt-2 text-xs text-gray-500">
        {weather.hasTypical
          ? "Days marked typical show last year's weather on the same dates as a guide; forecasts cover the next 16 days and replace them as your trip gets closer."
          : "Forecast"}{" "}
        · Weather data by <a href="https://open-meteo.com/" target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">Open-Meteo</a>
      </p>
    </section>
  );
}
