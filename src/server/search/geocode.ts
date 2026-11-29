import "server-only";
import { normalize, rememberLocation, resolveLocation, type KnownLocation } from "@/server/search/location";

// US place lookup through the free Open-Meteo geocoding API (no key; based on
// GeoNames). Results are cached per server instance. Lookups are best effort:
// if the service is slow or down, unknown places just show the usual
// "couldn't find that place" message.

const ENDPOINT = "https://geocoding-api.open-meteo.com/v1/search";
const TIMEOUT_MS = 2500;
const misses = new Map<string, number>();

type GeoResult = { id: number; name: string; latitude: number; longitude: number; timezone?: string; country_code?: string; admin1?: string; population?: number };

const STATE_CODES: Record<string, string> = {
  Alabama: "AL", Alaska: "AK", Arizona: "AZ", Arkansas: "AR", California: "CA", Colorado: "CO", Connecticut: "CT", Delaware: "DE",
  "District of Columbia": "DC", Florida: "FL", Georgia: "GA", Hawaii: "HI", Idaho: "ID", Illinois: "IL", Indiana: "IN", Iowa: "IA",
  Kansas: "KS", Kentucky: "KY", Louisiana: "LA", Maine: "ME", Maryland: "MD", Massachusetts: "MA", Michigan: "MI", Minnesota: "MN",
  Mississippi: "MS", Missouri: "MO", Montana: "MT", Nebraska: "NE", Nevada: "NV", "New Hampshire": "NH", "New Jersey": "NJ",
  "New Mexico": "NM", "New York": "NY", "North Carolina": "NC", "North Dakota": "ND", Ohio: "OH", Oklahoma: "OK", Oregon: "OR",
  Pennsylvania: "PA", "Rhode Island": "RI", "South Carolina": "SC", "South Dakota": "SD", Tennessee: "TN", Texas: "TX", Utah: "UT",
  Vermont: "VT", Virginia: "VA", Washington: "WA", "West Virginia": "WV", Wisconsin: "WI", Wyoming: "WY",
};

function toLocation(r: GeoResult): KnownLocation {
  const state = r.admin1 ? (STATE_CODES[r.admin1] ?? r.admin1) : "";
  return {
    id: `geo-${r.id}`,
    label: state ? `${r.name}, ${state}` : r.name,
    aliases: [],
    coordinates: { lat: r.latitude, lng: r.longitude },
    timeZone: r.timezone || "America/Los_Angeles",
  };
}

/** Up to `count` US places matching free text ("Austin", "Moab, UT"). */
export async function searchPlaces(text: string, count = 5): Promise<KnownLocation[]> {
  const q = text.trim().slice(0, 100);
  if (q.length < 2) return [];
  // The API matches place names; drop a trailing ", ST" and use it to rank.
  const [namePart, statePart] = q.split(",").map((s) => s.trim());
  const params = new URLSearchParams({ name: namePart, count: "10", language: "en", format: "json", countryCode: "US" });
  try {
    const res = await fetch(`${ENDPOINT}?${params}`, { signal: AbortSignal.timeout(TIMEOUT_MS), next: { revalidate: 86_400 } });
    if (!res.ok) return [];
    const data = (await res.json()) as { results?: GeoResult[] };
    let results = (data.results ?? []).filter((r) => r.country_code === "US");
    if (statePart) {
      const want = statePart.toLowerCase();
      const matching = results.filter((r) => (r.admin1 ?? "").toLowerCase() === want || (STATE_CODES[r.admin1 ?? ""] ?? "").toLowerCase() === want);
      if (matching.length) results = matching;
    }
    results.sort((a, b) => (b.population ?? 0) - (a.population ?? 0));
    return results.slice(0, count).map(toLocation);
  } catch {
    return [];
  }
}

/** Makes sure resolveLocation(text) works for any US city, looking it up once if needed. */
export async function ensureLocation(text: string | string[] | undefined): Promise<KnownLocation | null> {
  const value = (Array.isArray(text) ? text[0] : text)?.trim() ?? "";
  if (!value) return null;
  const known = resolveLocation(value);
  if (known) return known;
  const key = normalize(value);
  if ((misses.get(key) ?? 0) > Date.now()) return null;
  const [best] = await searchPlaces(value, 1);
  if (!best) {
    misses.set(key, Date.now() + 10 * 60_000);
    return null;
  }
  rememberLocation(value, best);
  return best;
}
