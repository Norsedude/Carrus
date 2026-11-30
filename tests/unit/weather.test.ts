import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { describeWeather, tripDays, tripWeather, weatherAdvice } = await import("@/server/weather");

const TZ = "America/Los_Angeles";
const SJC = { lat: 37.3639, lng: -121.9289 };

function series(dates: string[], code: number, hi: number, lo: number, extra: Record<string, unknown[]> = {}) {
  return { daily: { time: dates, weather_code: dates.map(() => code), temperature_2m_max: dates.map(() => hi), temperature_2m_min: dates.map(() => lo), ...extra } };
}

afterEach(() => vi.unstubAllGlobals());

describe("trip weather", () => {
  it("covers each calendar day of the trip in the pickup time zone", () => {
    expect(tripDays(new Date("2026-12-10T18:00:00Z"), new Date("2026-12-13T18:00:00Z"), TZ)).toEqual(["2026-12-10", "2026-12-11", "2026-12-12", "2026-12-13"]);
    // 11 pm Pacific is the next day in UTC; days follow the local calendar.
    expect(tripDays(new Date("2026-12-11T07:00:00Z"), new Date("2026-12-11T09:00:00Z"), TZ)).toEqual(["2026-12-10", "2026-12-11"]);
  });

  it("uses the forecast within 16 days and last year's weather beyond it", async () => {
    const fetchMock = vi.fn(async (input: string | URL) => {
      const url = new URL(String(input));
      if (url.hostname === "api.open-meteo.com") return new Response(JSON.stringify(series(["2026-12-10", "2026-12-11"], 61, 58, 44, { precipitation_probability_max: [80, 70], wind_speed_10m_max: [12, 9] })));
      return new Response(JSON.stringify(series(["2025-12-10", "2025-12-11", "2025-12-12", "2025-12-13", "2025-12-14", "2025-12-15", "2025-12-16"], 0, 62, 40, { precipitation_sum: [0, 0, 0, 0, 0, 0, 0.1] })));
    });
    vi.stubGlobal("fetch", fetchMock);
    const w = await tripWeather(SJC, new Date("2026-12-10T18:00:00Z"), new Date("2026-12-16T18:00:00Z"), TZ, new Date("2026-11-26T18:00:00Z"));
    expect(w?.days.map((d) => [d.date, d.source])).toEqual([
      ["2026-12-10", "forecast"], ["2026-12-11", "forecast"],
      ["2026-12-12", "typical"], ["2026-12-13", "typical"], ["2026-12-14", "typical"], ["2026-12-15", "typical"], ["2026-12-16", "typical"],
    ]);
    expect(w?.days[0]).toMatchObject({ highF: 58, lowF: 44, precipChance: 80 });
    expect(w?.hasTypical).toBe(true);
    // The forecast asks only for the days it covers (the 16th day from Nov 26 is Dec 11).
    const forecastUrl = new URL(String(fetchMock.mock.calls.find(([u]) => String(u).includes("api.open-meteo.com"))![0]));
    expect([forecastUrl.searchParams.get("start_date"), forecastUrl.searchParams.get("end_date")]).toEqual(["2026-12-10", "2026-12-11"]);
  });

  it("falls back to last year's weather when the forecast service is down, and to nothing when both are", async () => {
    vi.stubGlobal("fetch", vi.fn(async (input: string | URL) => {
      if (new URL(String(input)).hostname === "api.open-meteo.com") throw new Error("offline");
      return new Response(JSON.stringify(series(["2025-12-10", "2025-12-11"], 3, 57, 41)));
    }));
    const w = await tripWeather(SJC, new Date("2026-12-10T18:00:00Z"), new Date("2026-12-11T18:00:00Z"), TZ, new Date("2026-12-01T18:00:00Z"));
    expect(w?.days.map((d) => d.source)).toEqual(["typical", "typical"]);

    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("offline"); }));
    expect(await tripWeather(SJC, new Date("2026-12-10T18:00:00Z"), new Date("2026-12-11T18:00:00Z"), TZ, new Date("2026-12-01T18:00:00Z"))).toBeNull();
  });

  it("describes conditions and gives one useful tip", () => {
    expect(describeWeather(0).label).toBe("Clear");
    expect(describeWeather(63).icon).toBe("rain");
    expect(describeWeather(73).icon).toBe("snow");
    expect(describeWeather(95).label).toBe("Thunderstorms");
    const day = { date: "2026-12-10", highF: 60, lowF: 45, precipChance: 10, precipInches: null, windMph: 5, source: "forecast" as const };
    expect(weatherAdvice([{ ...day, code: 0 }])).toBeNull();
    expect(weatherAdvice([{ ...day, code: 61 }])).toMatch(/Rain/);
    expect(weatherAdvice([{ ...day, code: 71 }])).toMatch(/Snow/);
  });
});
