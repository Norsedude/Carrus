import { Fuel, Leaf, Zap, type LucideIcon } from "lucide-react";
import { FUEL_DETAILS, FUEL_LABELS, isFuelType, type FuelType } from "@/lib/fuel";

// Fuel type visuals. Colors use the themed palette so they work in dark mode:
// electric is green, hybrid uses the accent, gas is amber.

const ICON: Record<FuelType, LucideIcon> = { gas: Fuel, hybrid: Leaf, electric: Zap };
const TONE: Record<FuelType, { pill: string; disc: string; ring: string }> = {
  gas: { pill: "bg-amber-100 text-amber-900", disc: "bg-amber-100 text-amber-900", ring: "border-amber-300" },
  hybrid: { pill: "bg-accent-soft text-accent", disc: "bg-accent-soft text-accent", ring: "border-accent/40" },
  electric: { pill: "bg-emerald-100 text-emerald-900", disc: "bg-emerald-100 text-emerald-800", ring: "border-emerald-200" },
};

/** Unknown or missing values (old bookings) read as gas. */
export function fuelOf(value: unknown): FuelType {
  return isFuelType(value) ? value : "gas";
}

export function FuelIcon({ fuel, className = "size-4" }: { fuel: FuelType; className?: string }) {
  const Icon = ICON[fuel];
  return <Icon className={className} aria-hidden />;
}

/** Small pill for result cards and headers: icon plus "Gas", "Hybrid" or "Electric (EV)". */
export function FuelBadge({ fuel }: { fuel: FuelType }) {
  return (
    <span data-testid="fuel-badge" data-fuel={fuel} className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[0.72rem] font-medium tracking-wide ${TONE[fuel].pill}`}>
      <FuelIcon fuel={fuel} className="size-3.5" />
      {FUEL_LABELS[fuel]}
    </span>
  );
}

/**
 * Illustrated fuel-type card shown before booking: a large pictogram (pump,
 * leaf with pump, or plug bolt), the fuel type and what it means for the trip.
 */
export function FuelTypeArt({ fuel, compact = false }: { fuel: FuelType; compact?: boolean }) {
  const { title, note } = FUEL_DETAILS[fuel];
  const tone = TONE[fuel];
  return (
    <div data-testid="fuel-art" data-fuel={fuel} className={`flex items-center gap-4 rounded-2xl border ${tone.ring} p-4`}>
      <span aria-hidden className={`relative flex ${compact ? "size-12" : "size-16"} shrink-0 items-center justify-center rounded-full ${tone.disc}`}>
        <FuelIcon fuel={fuel} className={compact ? "size-6" : "size-8"} />
        {fuel === "hybrid" && (
          <span className="absolute -bottom-1 -right-1 flex size-7 items-center justify-center rounded-full border-2 border-white bg-amber-100 text-amber-900">
            <Fuel className="size-3.5" />
          </span>
        )}
        {fuel === "electric" && (
          <span className="absolute -bottom-1 -right-1 rounded-full border-2 border-white bg-emerald-100 px-1.5 py-0.5 text-[0.6rem] font-bold tracking-wider text-emerald-900">EV</span>
        )}
      </span>
      <span className="min-w-0">
        <span className="block text-xs font-medium uppercase tracking-[0.14em] text-gray-500">Fuel type</span>
        <span className="block font-semibold text-gray-900">{title}</span>
        {!compact && <span className="mt-0.5 block text-sm text-gray-600">{note}</span>}
      </span>
    </div>
  );
}
