// Trip estimates: distance, drive time and fuel or charging cost. Pure
// functions shared by the trip planner UI and unit tests.

export type Point = { lat: number; lng: number };
export type Efficiency = { kind: "gas"; mpg: number } | { kind: "ev"; kwhPer100mi: number };

/** Straight-line miles. */
export function milesBetween(a: Point, b: Point): number {
  const rad = (d: number) => (d * Math.PI) / 180;
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return 2 * 3958.76 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Roads are longer than a straight line; 1.25 is a common planning factor. */
export const ROAD_FACTOR = 1.25;
/** Average speed for drive-time estimates, mph (mix of highway and city). */
export const AVG_MPH = 50;

const EV = /\b(tesla|electric|ev\d?|ioniq|lightning|bolt|leaf|mach-e|polestar|rivian|lucid|id\.4|kona electric|niro ev)\b/i;

/** Typical efficiency by vehicle type; electric cars are detected from make/model/transmission. */
export function efficiencyFor(v: { make: string; model: string; vehicleType: string; transmission?: string; fuelType?: string }): Efficiency {
  const evKwh = v.vehicleType === "SUV" || v.vehicleType === "Truck" ? 38 : 28;
  if (v.fuelType === "electric") return { kind: "ev", kwhPer100mi: evKwh };
  if (v.fuelType !== "gas" && v.fuelType !== "hybrid" && EV.test(`${v.make} ${v.model} ${v.transmission ?? ""}`)) return { kind: "ev", kwhPer100mi: evKwh };
  const mpg: Record<string, number> = { Sedan: 32, SUV: 26, Minivan: 24, Van: 18, Truck: 20, Sports: 22, Luxury: 25 };
  const base = mpg[v.vehicleType] ?? 26;
  // Hybrids typically get about 40% more miles per gallon.
  return { kind: "gas", mpg: v.fuelType === "hybrid" ? Math.round(base * 1.4) : base };
}

export type Leg = { from: string; to: string; miles: number; hours: number };
export type TripEstimate = { legs: Leg[]; miles: number; hours: number; energy: number; energyUnit: "gal" | "kWh"; energyCostCents: number };

/** Route start -> stops -> back to start (the car is returned where it was picked up). */
export function estimateTrip(
  start: Point & { name: string },
  stops: (Point & { name: string })[],
  efficiency: Efficiency,
  pricePerUnit: number,
  options: { roundTrip?: boolean; extraMiles?: number } = {},
): TripEstimate {
  const path = [start, ...stops, ...(options.roundTrip !== false && stops.length ? [start] : [])];
  const legs: Leg[] = [];
  for (let i = 1; i < path.length; i++) {
    const miles = milesBetween(path[i - 1], path[i]) * ROAD_FACTOR;
    legs.push({ from: path[i - 1].name, to: path[i].name, miles, hours: miles / AVG_MPH });
  }
  const miles = legs.reduce((s, l) => s + l.miles, 0) + Math.max(0, options.extraMiles ?? 0);
  const energy = efficiency.kind === "gas" ? miles / efficiency.mpg : (miles * efficiency.kwhPer100mi) / 100;
  return {
    legs,
    miles,
    hours: miles / AVG_MPH,
    energy,
    energyUnit: efficiency.kind === "gas" ? "gal" : "kWh",
    energyCostCents: Math.round(energy * Math.max(0, pricePerUnit) * 100),
  };
}
