/**
 * Return fee rules (F7, US-P-07). Pure functions, mirrored exactly by
 * record_return_inspection in supabase/migrations/20261201000001_return_inspection.sql,
 * which is what actually charges. This copy lets the return form show the
 * partner the fees before they submit, and is the unit-tested statement of
 * the policy shown to customers before checkout (CONDITIONAL_CHARGES).
 *
 *   fuel:     $20.00 per quarter tank below the pickup level
 *   cleaning: $50.00 only if returned Dirty and not already Dirty at pickup
 *   damage:   flagged as a change, never priced automatically
 */
import type { Cleanliness, ConditionValues, FuelLevel } from "@/server/inspections/rules";

export const FUEL_FEE_PER_QUARTER_CENTS = 2000;
export const CLEANING_FEE_CENTS = 5000;

const QUARTERS: Record<FuelLevel, number> = { Full: 4, "3/4": 3, "1/2": 2, "1/4": 1, Empty: 0 };

/** Quarter tanks missing at return compared with pickup; never negative (a fuller tank is not credited). */
export function quartersBelowPickup(pickup: FuelLevel, returned: FuelLevel): number {
  return Math.max(QUARTERS[pickup] - QUARTERS[returned], 0);
}

export function fuelFeeCents(pickup: FuelLevel, returned: FuelLevel): number {
  return quartersBelowPickup(pickup, returned) * FUEL_FEE_PER_QUARTER_CENTS;
}

export function cleaningFeeCents(pickup: Cleanliness, returned: Cleanliness): number {
  return returned === "Dirty" && pickup !== "Dirty" ? CLEANING_FEE_CENTS : 0;
}

/** "Fuel level Full to 1/2", in the same words the database uses in the customer's notice. */
export function conditionChanges(pickup: ConditionValues, returned: ConditionValues): string[] {
  const changes: string[] = [];
  if (pickup.exteriorDamage !== returned.exteriorDamage) changes.push(`Exterior damage ${pickup.exteriorDamage} to ${returned.exteriorDamage}`);
  if (pickup.fuelLevel !== returned.fuelLevel) changes.push(`Fuel level ${pickup.fuelLevel} to ${returned.fuelLevel}`);
  if (pickup.cleanliness !== returned.cleanliness) changes.push(`Cleanliness ${pickup.cleanliness} to ${returned.cleanliness}`);
  return changes;
}

export type ReturnFees = { fuelCents: number; cleaningCents: number; totalCents: number; quarters: number };

/** Both fees for a pickup/return pair. Unknown or blank selections count as no fee. */
export function returnFees(pickup: ConditionValues, returned: Partial<ConditionValues>): ReturnFees {
  const fuelKnown = returned.fuelLevel && returned.fuelLevel in QUARTERS && pickup.fuelLevel in QUARTERS;
  const quarters = fuelKnown ? quartersBelowPickup(pickup.fuelLevel as FuelLevel, returned.fuelLevel as FuelLevel) : 0;
  const fuelCents = quarters * FUEL_FEE_PER_QUARTER_CENTS;
  const cleaningCents = returned.cleanliness ? cleaningFeeCents(pickup.cleanliness as Cleanliness, returned.cleanliness as Cleanliness) : 0;
  return { fuelCents, cleaningCents, totalCents: fuelCents + cleaningCents, quarters };
}
