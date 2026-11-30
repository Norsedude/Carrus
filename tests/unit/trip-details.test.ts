import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { describeStep, estimateRoute } = await import("@/server/directions");
const { orderReference, orderTasks, orderPickup } = await import("@/server/booking/external-trip");
const { PUBLIC_DEMO_CATALOG, buildPublicDemoListing, publicDemoPickup } = await import("@/server/search/providers/public-demo");
const { distanceMiles } = await import("@/server/search/location");

const SJC = { lat: 37.3639, lng: -121.9289 };

describe("Carrus Fleet pickup spots", () => {
  it("puts every car searched at an airport in that airport's rental car center", () => {
    for (const car of PUBLIC_DEMO_CATALOG.slice(0, 3)) {
      expect(publicDemoPickup(car.id, SJC)).toEqual({ label: "SJC Rental Car Center", coordinates: SJC });
    }
    const listing = buildPublicDemoListing(PUBLIC_DEMO_CATALOG[0], { pickupAt: new Date("2026-12-10T18:00:00Z"), returnAt: new Date("2026-12-13T18:00:00Z"), coordinates: SJC }, null);
    expect(listing.locationLabel).toBe("SJC Rental Car Center");
  });

  it("names a spot after the nearest place elsewhere, staying close to the search", () => {
    const downtown = { lat: 37.3382, lng: -121.8863 };
    const spot = publicDemoPickup("PUB-TOYOTA-COROLLA", downtown);
    expect(spot.label).toBe("Carrus pickup spot, San Jose");
    expect(distanceMiles(downtown, spot.coordinates)).toBeLessThan(7);
    expect(publicDemoPickup("PUB-TOYOTA-COROLLA", { lat: 44.0, lng: -110.5 }).label).toBe("Carrus pickup spot");
  });
});

describe("driving directions", () => {
  it("turns router steps into plain sentences", () => {
    expect(describeStep({ distance: 0, name: "Airport Blvd", maneuver: { type: "depart", modifier: "north" } })).toBe("Head north on Airport Blvd");
    expect(describeStep({ distance: 500, name: "N 1st St", maneuver: { type: "turn", modifier: "left" } })).toBe("Turn left onto N 1st St");
    expect(describeStep({ distance: 900, ref: "US 101", maneuver: { type: "on ramp", modifier: "right" } })).toBe("Take the ramp on the right onto US 101");
    expect(describeStep({ distance: 300, name: "", maneuver: { type: "roundabout", exit: 2 } })).toBe("At the roundabout, take exit 2");
    expect(describeStep({ distance: 0, maneuver: { type: "arrive" } })).toBe("Arrive at the pickup location");
  });

  it("falls back to a flagged straight-line estimate", () => {
    const r = estimateRoute({ lat: 37.3352, lng: -121.8811 }, SJC);
    expect(r.approximate).toBe(true);
    expect(r.miles).toBeGreaterThan(3);
    expect(r.minutes).toBeGreaterThanOrEqual(1);
    expect(r.path).toHaveLength(2);
  });
});

describe("external-source reservations", () => {
  it("shows a CX reference, also for older orders", () => {
    expect(orderReference({ id: "df0d97c6-0000-4000-8000-000000000000", demo_reference: "DEMO-DF0D97C6" })).toBe("CX-DF0D97C6");
    expect(orderReference({ id: "ab12cd34-0000-4000-8000-000000000000", demo_reference: null })).toBe("CX-AB12CD34");
  });

  it("asks for the driver's license and insurance until they are on the profile", () => {
    const now = new Date("2026-12-01T00:00:00Z");
    const order = { return_at: "2026-12-13T18:00:00Z" };
    expect(orderTasks(order, [], now).map((t) => [t.key, t.done])).toEqual([["drivers_license", false], ["insurance", false]]);
    expect(orderTasks(order, ["drivers_license", "insurance"], now).every((t) => t.done)).toBe(true);
    expect(orderTasks({ return_at: "2026-11-01T00:00:00Z" }, [], now)).toEqual([]);
  });

  it("gives airport pickups rental-center instructions", () => {
    const listing = buildPublicDemoListing(PUBLIC_DEMO_CATALOG[3], { pickupAt: new Date("2026-12-10T18:00:00Z"), returnAt: new Date("2026-12-13T18:00:00Z"), coordinates: SJC }, null);
    const pickup = orderPickup({ listing_snapshot: listing } as never);
    expect(pickup).toMatchObject({ label: "SJC Rental Car Center", lat: SJC.lat, lng: SJC.lng });
    expect(pickup.instructions).toContain("SJC Rental Car Center");
  });
});
