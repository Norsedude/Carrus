// Fuel type of a listing: gas (internal combustion), hybrid or fully electric.
// Shared by search, the listing editor, listing pages and checkout.

export const FUEL_TYPES = ["gas", "hybrid", "electric"] as const;
export type FuelType = (typeof FUEL_TYPES)[number];

export const FUEL_LABELS: Record<FuelType, string> = {
  gas: "Gas",
  hybrid: "Hybrid",
  electric: "Electric (EV)",
};

/** Longer wording for the listing editor and the "before you book" note. */
export const FUEL_DETAILS: Record<FuelType, { title: string; note: string }> = {
  gas: { title: "Gas", note: "Runs on gasoline. Return it with the same fuel level you picked it up with." },
  hybrid: { title: "Hybrid", note: "Gas and electric working together for better mileage. Fill up with regular gas; no charging needed." },
  electric: { title: "Electric vehicle (EV)", note: "Fully electric, no gas. Plan charging stops for longer drives and return it with a similar charge level." },
};

export function isFuelType(value: unknown): value is FuelType {
  return typeof value === "string" && (FUEL_TYPES as readonly string[]).includes(value);
}

const ELECTRIC = /\b(tesla|rivian|lucid|polestar|electric|ev\d?|ioniq [56]|lightning|mach-e|bolt|leaf|id\.4|cybertruck)\b/i;
const HYBRID = /\b(hybrid|prius)\b/i;

/** Best guess from free text, for sources that do not state a fuel type. */
export function inferFuelType(v: { make: string; model: string; transmission?: string }): FuelType {
  const text = `${v.make} ${v.model} ${v.transmission ?? ""}`;
  if (ELECTRIC.test(text)) return "electric";
  if (HYBRID.test(text)) return "hybrid";
  return "gas";
}
