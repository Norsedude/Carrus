import { describe, expect, it } from "vitest";
import { openTaskCount, prepTasks } from "@/lib/pickup-tasks";
import { AGREEMENT_DISCLAIMER, agreementSections } from "@/lib/rental-agreement";
import { SAVED_DEMO_CARD, validateCard } from "@/server/payments/simulated";

const base = { agreementSigned: false, documents: [] as ("drivers_license" | "insurance")[], pickupChecked: false };

describe("pickup checklist", () => {
  it("lists agreement, license, insurance and pickup photos for an upcoming reservation", () => {
    const tasks = prepTasks({ ...base, state: "confirmed" });
    expect(tasks.map((t) => t.key)).toEqual(["agreement", "drivers_license", "insurance", "pickup_photos"]);
    expect(openTaskCount(tasks)).toBe(4);
    // Pickup photos only open once the host marks the car ready.
    expect(tasks.find((t) => t.key === "pickup_photos")).toMatchObject({ available: false, done: false });
    expect(prepTasks({ ...base, state: "ready_for_pickup" }).find((t) => t.key === "pickup_photos")?.available).toBe(true);
  });

  it("marks finished steps done", () => {
    const tasks = prepTasks({ state: "ready_for_pickup", agreementSigned: true, documents: ["insurance", "drivers_license"], pickupChecked: true });
    expect(tasks.every((t) => t.done)).toBe(true);
    expect(openTaskCount(prepTasks({ ...base, state: "pending_partner", documents: ["insurance"] }))).toBe(3);
  });

  it("has nothing to do once the trip started or the reservation closed", () => {
    for (const state of ["active", "completed", "cancelled", "declined", "expired", "payment_failed"]) {
      expect(prepTasks({ ...base, state })).toEqual([]);
    }
  });
});

describe("rental agreement", () => {
  it("names the renter, host, car, dates, price and cancellation terms", () => {
    const text = agreementSections({ renter: "Gwen Guest", host: "Bay Area Rides", vehicle: "2024 Toyota Corolla (CAR-003)", location: "SJC", pickup: "Dec 10", dropoff: "Dec 13", total: "$210.00", freeCancelUntil: "Dec 9" })
      .map((s) => `${s.heading} ${s.body}`)
      .join(" ");
    for (const part of ["Gwen Guest", "Bay Area Rides", "2024 Toyota Corolla", "Dec 10", "Dec 13", "$210.00", "free until Dec 9", "driver's license", "insurance"]) {
      expect(text).toContain(part);
    }
    expect(AGREEMENT_DISCLAIMER).toMatch(/not a legal contract/);
  });
});

describe("demo card on file", () => {
  it("is the approving test card and passes card validation", () => {
    expect(SAVED_DEMO_CARD.number).toBe("4242424242424242");
    expect(validateCard({ number: SAVED_DEMO_CARD.number, expiry: SAVED_DEMO_CARD.expiry, cvc: SAVED_DEMO_CARD.cvc, zip: SAVED_DEMO_CARD.zip }, new Date("2026-11-28T00:00:00Z"))).toEqual({});
  });
});
