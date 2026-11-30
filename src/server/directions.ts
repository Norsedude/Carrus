import "server-only";
import { distanceMiles, type Coordinates } from "@/server/search/location";

// Driving directions through the public OSRM demo router (OpenStreetMap data,
// no key). The browser asks our server, so the renter's location is never sent
// to a third party from their browser and nothing is stored. If the router is
// slow or down we return a straight-line estimate, flagged as approximate.

const ENDPOINT = "https://router.project-osrm.org/route/v1/driving";
const USER_AGENT = "CarrusDemo/0.1 (non-commercial student class project)";
const TIMEOUT_MS = 4000;
const METERS_PER_MILE = 1609.344;

export type RouteStep = { instruction: string; miles: number };
export type Route = {
  miles: number;
  minutes: number;
  /** [lat, lng] points along the road (or just the two ends when approximate). */
  path: [number, number][];
  steps: RouteStep[];
  approximate: boolean;
};

type OsrmStep = {
  distance: number;
  name?: string;
  ref?: string;
  maneuver: { type: string; modifier?: string; exit?: number };
};
type OsrmResponse = {
  code: string;
  routes?: { distance: number; duration: number; geometry: { coordinates: [number, number][] }; legs: { steps: OsrmStep[] }[] }[];
};

const round = (n: number, places = 1) => Math.round(n * 10 ** places) / 10 ** places;

/** A plain-English sentence for one OSRM step. */
export function describeStep(step: OsrmStep): string {
  const road = step.name || step.ref || "";
  const onto = road ? ` onto ${road}` : "";
  const dir = step.maneuver.modifier ?? "";
  switch (step.maneuver.type) {
    case "depart":
      return road ? `Head ${dir || "out"} on ${road}` : "Start driving";
    case "arrive":
      return "Arrive at the pickup location";
    case "roundabout":
    case "rotary":
      return `At the roundabout, take exit ${step.maneuver.exit ?? 1}${onto}`;
    case "merge":
      return `Merge${dir ? ` ${dir}` : ""}${onto}`;
    case "on ramp":
      return `Take the ramp${dir ? ` on the ${dir}` : ""}${onto}`;
    case "off ramp":
      return `Take the exit${dir ? ` on the ${dir}` : ""}${onto}`;
    case "fork":
      return `Keep ${dir.replace("slight ", "") || "ahead"} at the fork${onto}`;
    case "end of road":
      return `At the end of the road, turn ${dir || "as signed"}${onto}`;
    case "continue":
    case "new name":
      return `Continue${dir && dir !== "straight" ? ` ${dir}` : ""}${onto}`;
    default:
      if (dir === "uturn") return `Make a U-turn${onto}`;
      if (dir === "straight") return `Go straight${onto}`;
      return `Turn ${dir || "ahead"}${onto}`;
  }
}

/** Straight-line fallback: 1.3x the crow-flies distance at an average 30 mph. */
export function estimateRoute(from: Coordinates, to: Coordinates): Route {
  const miles = round(distanceMiles(from, to) * 1.3);
  return {
    miles,
    minutes: Math.max(1, Math.round((miles / 30) * 60)),
    path: [[from.lat, from.lng], [to.lat, to.lng]],
    steps: [],
    approximate: true,
  };
}

export async function drivingRoute(from: Coordinates, to: Coordinates): Promise<Route> {
  const url = `${ENDPOINT}/${from.lng},${from.lat};${to.lng},${to.lat}?overview=full&geometries=geojson&steps=true`;
  try {
    const response = await fetch(url, { headers: { "User-Agent": USER_AGENT, Accept: "application/json" }, signal: AbortSignal.timeout(TIMEOUT_MS), cache: "no-store" });
    if (!response.ok) return estimateRoute(from, to);
    const data = (await response.json()) as OsrmResponse;
    const route = data.code === "Ok" ? data.routes?.[0] : undefined;
    if (!route) return estimateRoute(from, to);
    const steps = route.legs
      .flatMap((leg) => leg.steps)
      .map((s) => ({ instruction: describeStep(s), miles: round(s.distance / METERS_PER_MILE) }))
      // Drop OSRM's zero-length "continue" noise but keep depart and arrive.
      .filter((s, i, all) => i === 0 || i === all.length - 1 || s.miles > 0);
    return {
      miles: round(route.distance / METERS_PER_MILE),
      minutes: Math.max(1, Math.round(route.duration / 60)),
      path: route.geometry.coordinates.map(([lng, lat]) => [lat, lng]),
      steps,
      approximate: false,
    };
  } catch {
    return estimateRoute(from, to);
  }
}
