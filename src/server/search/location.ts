// LocationService. A built-in list of Bay Area places and major US cities
// (instant, offline), plus any other US city looked up through the free
// Open-Meteo geocoder (see geocode.ts) and cached here for later lookups.

export type Coordinates = { lat: number; lng: number };

export type KnownLocation = {
  id: string;
  label: string;
  aliases: string[];
  coordinates: Coordinates;
  timeZone: string;
};

const TZ = "America/Los_Angeles";

export const KNOWN_LOCATIONS: KnownLocation[] = [
  { id: "sjc", label: "San José Mineta International Airport (SJC)", aliases: ["sjc", "san jose airport", "mineta"], coordinates: { lat: 37.3639, lng: -121.9289 }, timeZone: TZ },
  { id: "san-jose", label: "San Jose, CA", aliases: ["san jose", "san josé", "san jose ca", "san jose, california"], coordinates: { lat: 37.3382, lng: -121.8863 }, timeZone: TZ },
  { id: "sjsu", label: "San José State University", aliases: ["sjsu", "san jose state"], coordinates: { lat: 37.3352, lng: -121.8811 }, timeZone: TZ },
  { id: "santa-clara", label: "Santa Clara, CA", aliases: ["santa clara"], coordinates: { lat: 37.3541, lng: -121.9552 }, timeZone: TZ },
  { id: "sunnyvale", label: "Sunnyvale, CA", aliases: ["sunnyvale"], coordinates: { lat: 37.3688, lng: -122.0363 }, timeZone: TZ },
  { id: "palo-alto", label: "Palo Alto, CA", aliases: ["palo alto"], coordinates: { lat: 37.4419, lng: -122.143 }, timeZone: TZ },
  { id: "fremont", label: "Fremont, CA", aliases: ["fremont"], coordinates: { lat: 37.5485, lng: -121.9886 }, timeZone: TZ },
  { id: "oak", label: "Oakland International Airport (OAK)", aliases: ["oak", "oakland airport", "oakland"], coordinates: { lat: 37.7126, lng: -122.2197 }, timeZone: TZ },
  { id: "sfo", label: "San Francisco International Airport (SFO)", aliases: ["sfo", "san francisco airport"], coordinates: { lat: 37.6213, lng: -122.379 }, timeZone: TZ },
  { id: "san-francisco", label: "San Francisco, CA", aliases: ["san francisco", "sf"], coordinates: { lat: 37.7749, lng: -122.4194 }, timeZone: TZ },
  // Major US cities and airports (booking outside the Bay Area).
  { id: "lax", label: "Los Angeles International Airport (LAX)", aliases: ["lax", "los angeles airport"], coordinates: { lat: 33.9416, lng: -118.4085 }, timeZone: TZ },
  { id: "los-angeles", label: "Los Angeles, CA", aliases: ["los angeles", "la"], coordinates: { lat: 34.0522, lng: -118.2437 }, timeZone: TZ },
  { id: "san-diego", label: "San Diego, CA", aliases: ["san diego"], coordinates: { lat: 32.7157, lng: -117.1611 }, timeZone: TZ },
  { id: "sacramento", label: "Sacramento, CA", aliases: ["sacramento"], coordinates: { lat: 38.5816, lng: -121.4944 }, timeZone: TZ },
  { id: "seattle", label: "Seattle, WA", aliases: ["seattle", "sea"], coordinates: { lat: 47.6062, lng: -122.3321 }, timeZone: TZ },
  { id: "portland", label: "Portland, OR", aliases: ["portland", "pdx"], coordinates: { lat: 45.5152, lng: -122.6784 }, timeZone: TZ },
  { id: "las-vegas", label: "Las Vegas, NV", aliases: ["las vegas", "vegas", "las"], coordinates: { lat: 36.1699, lng: -115.1398 }, timeZone: TZ },
  { id: "phoenix", label: "Phoenix, AZ", aliases: ["phoenix", "phx"], coordinates: { lat: 33.4484, lng: -112.074 }, timeZone: "America/Phoenix" },
  { id: "denver", label: "Denver, CO", aliases: ["denver", "den"], coordinates: { lat: 39.7392, lng: -104.9903 }, timeZone: "America/Denver" },
  { id: "austin", label: "Austin, TX", aliases: ["austin", "aus"], coordinates: { lat: 30.2672, lng: -97.7431 }, timeZone: "America/Chicago" },
  { id: "dallas", label: "Dallas, TX", aliases: ["dallas", "dfw"], coordinates: { lat: 32.7767, lng: -96.797 }, timeZone: "America/Chicago" },
  { id: "chicago", label: "Chicago, IL", aliases: ["chicago", "ord"], coordinates: { lat: 41.8781, lng: -87.6298 }, timeZone: "America/Chicago" },
  { id: "atlanta", label: "Atlanta, GA", aliases: ["atlanta", "atl"], coordinates: { lat: 33.749, lng: -84.388 }, timeZone: "America/New_York" },
  { id: "miami", label: "Miami, FL", aliases: ["miami", "mia"], coordinates: { lat: 25.7617, lng: -80.1918 }, timeZone: "America/New_York" },
  { id: "orlando", label: "Orlando, FL", aliases: ["orlando", "mco"], coordinates: { lat: 28.5383, lng: -81.3792 }, timeZone: "America/New_York" },
  { id: "new-york", label: "New York, NY", aliases: ["new york", "nyc", "manhattan"], coordinates: { lat: 40.7128, lng: -74.006 }, timeZone: "America/New_York" },
  { id: "boston", label: "Boston, MA", aliases: ["boston", "bos"], coordinates: { lat: 42.3601, lng: -71.0589 }, timeZone: "America/New_York" },
  { id: "washington-dc", label: "Washington, DC", aliases: ["washington dc", "dc", "washington"], coordinates: { lat: 38.9072, lng: -77.0369 }, timeZone: "America/New_York" },
  { id: "honolulu", label: "Honolulu, HI", aliases: ["honolulu", "hnl", "hawaii"], coordinates: { lat: 21.3069, lng: -157.8583 }, timeZone: "Pacific/Honolulu" },
];

/** Places found through the geocoder, keyed by normalized text and label (per server instance). */
const geocoded = new Map<string, KnownLocation>();
export function rememberLocation(query: string, location: KnownLocation): void {
  geocoded.set(normalize(query), location);
  geocoded.set(normalize(location.label), location);
}

export function normalize(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9 ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Resolve free text (or a location id) to a known location; null when unknown. */
export function resolveLocation(text: string): KnownLocation | null {
  const q = normalize(text);
  if (!q) return null;
  const found = geocoded.get(q);
  if (found) return found;
  const exact = KNOWN_LOCATIONS.find(
    (l) => l.id === q || normalize(l.label) === q || l.aliases.some((a) => normalize(a) === q),
  );
  if (exact) return exact;
  // Fall back to a prefix match so "San Jose, CA 95112" or "Palo" still resolve.
  return (
    KNOWN_LOCATIONS.find((l) =>
      [l.label, ...l.aliases].some((name) => {
        const n = normalize(name);
        // Whole-word prefixes only, so "lake tahoe" does not match "la" and
        // "denton" does not match "den".
        if (n.length >= 4 && (q === n || q.startsWith(`${n} `))) return true;
        return q.length >= 4 && (n === q || n.startsWith(`${q} `) || (n.startsWith(q) && name.length > 4 && q.length >= 5));
      }),
    ) ?? null
  );
}

const EARTH_RADIUS_MILES = 3958.7613;

/** Straight-line (great-circle) distance in miles. */
export function distanceMiles(a: Coordinates, b: Coordinates): number {
  const rad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_MILES * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Point `miles` from `origin` along `bearingDeg` (used by seed fixtures). */
export function offsetByMiles(origin: Coordinates, miles: number, bearingDeg: number): Coordinates {
  const rad = (deg: number) => (deg * Math.PI) / 180;
  const deg = (r: number) => (r * 180) / Math.PI;
  const d = miles / EARTH_RADIUS_MILES;
  const lat1 = rad(origin.lat);
  const lng1 = rad(origin.lng);
  const brg = rad(bearingDeg);
  const lat2 = Math.asin(Math.sin(lat1) * Math.cos(d) + Math.cos(lat1) * Math.sin(d) * Math.cos(brg));
  const lng2 =
    lng1 +
    Math.atan2(Math.sin(brg) * Math.sin(d) * Math.cos(lat1), Math.cos(d) - Math.sin(lat1) * Math.sin(lat2));
  return { lat: deg(lat2), lng: deg(lng2) };
}
