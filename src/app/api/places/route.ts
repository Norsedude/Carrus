import type { NextRequest } from "next/server";
import { fail, ok } from "@/lib/api";
import { allowRequest, RATE_LIMITED_MESSAGE } from "@/lib/rate-limit";
import { searchPlaces } from "@/server/search/geocode";
import { KNOWN_LOCATIONS, normalize } from "@/server/search/location";

// GET /api/places?q=moab -> up to 5 US places { label, lat, lng, timeZone } for the trip planner.
export async function GET(request: NextRequest) {
  if (!(await allowRequest("api"))) return fail(429, { code: "rate_limited", message: RATE_LIMITED_MESSAGE });
  const q = (request.nextUrl.searchParams.get("q") ?? "").trim();
  if (q.length < 2) return ok([]);
  const n = normalize(q);
  const local = KNOWN_LOCATIONS.filter((l) => [l.label, ...l.aliases].some((name) => normalize(name).startsWith(n))).slice(0, 3);
  const remote = local.length >= 3 ? [] : await searchPlaces(q, 5);
  const seen = new Set<string>();
  const places = [...local, ...remote]
    .filter((l) => (seen.has(l.label) ? false : (seen.add(l.label), true)))
    .slice(0, 5)
    .map((l) => ({ label: l.label, lat: l.coordinates.lat, lng: l.coordinates.lng, timeZone: l.timeZone }));
  return ok(places);
}
