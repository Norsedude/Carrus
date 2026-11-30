import { describe, expect, it } from "vitest";
import { nearestMetro, US_AVERAGE } from "@/lib/regional-rates";
import { efficiencyFor, estimateTrip, milesBetween } from "@/lib/trip-costs";
import { previewCancellation, previewOrderCancellation } from "@/server/booking/cancellation";
import { resolveLocation } from "@/server/search/location";

const booking = (state: string, pickupIso: string) => ({ state, pickup_at: pickupIso, total_cents: 24000, price_snapshot: { dailyRateCents: 6000 } });
const now = new Date("2026-12-01T12:00:00Z");

describe("cancellation policy (D-034)", () => {
  it("customer: free 24 hours or more before pickup, inclusive", () => {
    expect(previewCancellation(booking("confirmed", "2026-12-05T12:00:00Z"), "customer", now)).toMatchObject({ allowed: true, feeCents: 0, refundCents: 24000, free: true });
    expect(previewCancellation(booking("confirmed", "2026-12-02T12:00:00Z"), "customer", now)).toMatchObject({ feeCents: 0, refundCents: 24000 });
  });
  it("customer: inside 24 hours, one day's rate is kept", () => {
    expect(previewCancellation(booking("ready_for_pickup", "2026-12-02T11:59:00Z"), "customer", now)).toMatchObject({ feeCents: 6000, refundCents: 18000, free: false });
  });
  it("pending requests and partner/admin cancellations are always free", () => {
    expect(previewCancellation(booking("pending_partner", "2026-12-01T13:00:00Z"), "customer", now)).toMatchObject({ feeCents: 0 });
    expect(previewCancellation(booking("confirmed", "2026-12-01T13:00:00Z"), "partner", now)).toMatchObject({ feeCents: 0, refundCents: 24000 });
  });
  it("trips under way, finished or already cancelled cannot be cancelled", () => {
    for (const state of ["active", "completed", "cancelled", "declined"]) {
      expect(previewCancellation(booking(state, "2026-12-05T12:00:00Z"), "customer", now).allowed).toBe(false);
    }
  });
});

describe("Carrus Fleet order cancellation (same policy)", () => {
  const order = (state: string, pickupIso: string) => ({ state, pickup_at: pickupIso, total_cents: 21952, listing_snapshot: { dailyRateCents: 4900 } });
  it("free 24 hours or more before pickup; inside 24 hours one day's rate is kept", () => {
    expect(previewOrderCancellation(order("confirmed", "2026-12-02T12:00:00Z"), now)).toMatchObject({ allowed: true, feeCents: 0, refundCents: 21952, free: true });
    expect(previewOrderCancellation(order("confirmed", "2026-12-02T11:00:00Z"), now)).toMatchObject({ allowed: true, feeCents: 4900, refundCents: 17052, free: false });
  });
  it("not once the pickup time has passed, and not twice", () => {
    expect(previewOrderCancellation(order("confirmed", "2026-12-01T12:00:00Z"), now).allowed).toBe(false);
    expect(previewOrderCancellation(order("cancelled", "2026-12-05T12:00:00Z"), now).allowed).toBe(false);
    expect(previewOrderCancellation(order("pending", "2026-12-05T12:00:00Z"), now).allowed).toBe(false);
  });
});

describe("trip estimates", () => {
  const sjc = { lat: 37.3639, lng: -121.9289, name: "SJC" };
  const monterey = { lat: 36.6002, lng: -121.8947, name: "Monterey" };
  it("straight-line distance is right (SJC to Monterey ~53 mi)", () => {
    expect(milesBetween(sjc, monterey)).toBeGreaterThan(50);
    expect(milesBetween(sjc, monterey)).toBeLessThan(56);
  });
  it("round trip with road factor, fuel cost from mpg and price", () => {
    const est = estimateTrip(sjc, [monterey], { kind: "gas", mpg: 30 }, 5, { extraMiles: 20 });
    expect(est.legs).toHaveLength(2);
    expect(est.miles).toBeCloseTo(milesBetween(sjc, monterey) * 2 * 1.25 + 20, 5);
    expect(est.energyUnit).toBe("gal");
    expect(est.energyCostCents).toBe(Math.round((est.miles / 30) * 5 * 100));
  });
  it("electric cars use kWh", () => {
    expect(efficiencyFor({ make: "Tesla", model: "Model 3", vehicleType: "Sedan" })).toEqual({ kind: "ev", kwhPer100mi: 28 });
    expect(efficiencyFor({ make: "Ford", model: "F-150 Lightning", vehicleType: "Truck" })).toEqual({ kind: "ev", kwhPer100mi: 38 });
    expect(efficiencyFor({ make: "Ford", model: "Explorer", vehicleType: "SUV" })).toEqual({ kind: "gas", mpg: 26 });
    expect(estimateTrip(sjc, [monterey], { kind: "ev", kwhPer100mi: 25 }, 0.5).energyUnit).toBe("kWh");
  });
  it("area rates come from the nearest metro, else the U.S. average", () => {
    expect(nearestMetro({ lat: 37.33, lng: -121.88 }).state).toBe("CA");
    expect(nearestMetro({ lat: 30.27, lng: -97.74 }).name).toBe("Austin");
    expect(nearestMetro({ lat: 44.5, lng: -103.5 })).toBe(US_AVERAGE); // rural South Dakota
  });
});

describe("locations beyond the Bay Area", () => {
  it("knows major US cities and airports", () => {
    expect(resolveLocation("Austin")?.timeZone).toBe("America/Chicago");
    expect(resolveLocation("LAX")?.id).toBe("lax");
    expect(resolveLocation("nyc")?.label).toBe("New York, NY");
  });
  it("short aliases do not swallow other places", () => {
    expect(resolveLocation("Lake Tahoe")).toBeNull();
    expect(resolveLocation("Denton, TX")).toBeNull();
    expect(resolveLocation("Palo")?.id).toBe("palo-alto");
  });
});
