import { describe, expect, it } from "vitest";
import {
  CLEANING_FEE_CENTS,
  FUEL_FEE_PER_QUARTER_CENTS,
  cleaningFeeCents,
  conditionChanges,
  fuelFeeCents,
  quartersBelowPickup,
  returnFees,
} from "@/server/inspections/fees";
import { CONDITIONAL_CHARGES } from "@/server/pricing/pricing";

const pickup = { exteriorDamage: "None", fuelLevel: "Full", cleanliness: "Clean" };

describe("fuel fee: $20 per quarter tank below the pickup level", () => {
  it("TC-RA02: Full at pickup, 1/2 at return is two quarters, $40.00", () => {
    expect(quartersBelowPickup("Full", "1/2")).toBe(2);
    expect(fuelFeeCents("Full", "1/2")).toBe(4000);
  });
  it("charges every level below pickup, and nothing at or above it", () => {
    expect(["Full", "3/4", "1/2", "1/4", "Empty"].map((l) => fuelFeeCents("Full", l as "Full"))).toEqual([0, 2000, 4000, 6000, 8000]);
    expect(fuelFeeCents("1/2", "Full")).toBe(0);
    expect(fuelFeeCents("1/4", "1/4")).toBe(0);
  });
});

describe("cleaning fee: $50 only for Dirty", () => {
  it("TC-RA01 / TC-RA03: Light dirt is normal wear", () => {
    expect(cleaningFeeCents("Clean", "Light dirt")).toBe(0);
  });
  it("TC-RA02: Clean at pickup, Dirty at return is $50.00", () => {
    expect(cleaningFeeCents("Clean", "Dirty")).toBe(5000);
  });
  it("is not charged when the car was already Dirty at pickup", () => {
    expect(cleaningFeeCents("Dirty", "Dirty")).toBe(0);
  });
});

describe("returnFees and the changes since pickup", () => {
  it("TC-RA01: Light dirt flags one change and charges nothing", () => {
    const returned = { exteriorDamage: "None", fuelLevel: "Full", cleanliness: "Light dirt" };
    expect(returnFees(pickup, returned)).toEqual({ fuelCents: 0, cleaningCents: 0, totalCents: 0, quarters: 0 });
    expect(conditionChanges(pickup, returned)).toEqual(["Cleanliness Clean to Light dirt"]);
  });
  it("TC-RA02: $90.00 in fees on a $356.40 rental totals $446.40", () => {
    const returned = { exteriorDamage: "None", fuelLevel: "1/2", cleanliness: "Dirty" };
    const fees = returnFees(pickup, returned);
    expect(fees).toEqual({ fuelCents: 4000, cleaningCents: 5000, totalCents: 9000, quarters: 2 });
    expect(35640 + fees.totalCents).toBe(44640);
    expect(conditionChanges(pickup, returned)).toEqual(["Fuel level Full to 1/2", "Cleanliness Clean to Dirty"]);
  });
  it("flags damage without pricing it", () => {
    const returned = { exteriorDamage: "Minor", fuelLevel: "Full", cleanliness: "Clean" };
    expect(returnFees(pickup, returned).totalCents).toBe(0);
    expect(conditionChanges(pickup, returned)).toEqual(["Exterior damage None to Minor"]);
  });
  it("shows no fee while the form is incomplete", () => {
    expect(returnFees(pickup, {}).totalCents).toBe(0);
    expect(returnFees(pickup, { fuelLevel: "", cleanliness: "" }).totalCents).toBe(0);
  });
});

describe("the fees match the policy customers see before checkout", () => {
  it("uses the same amounts as CONDITIONAL_CHARGES", () => {
    const labels = CONDITIONAL_CHARGES.map((c) => c.label).join(" | ");
    expect(labels).toContain(`Cleaning fee: $${CLEANING_FEE_CENTS / 100}`);
    expect(labels).toContain(`Fuel: $${FUEL_FEE_PER_QUARTER_CENTS / 100} per quarter tank`);
  });
});
