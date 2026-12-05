import { describe, expect, it } from "vitest";
import { bookingSteps, openingReplies, type BookingFacts } from "@/lib/conversation-context";
import { fitInboxLayout, normalizeInboxLayout } from "@/lib/inbox-layout";

const facts: BookingFacts = { state: "confirmed", agreementSigned: false, documents: [], pickupChecked: false };
const steps = (state: string, viewer: "customer" | "partner" = "customer") => bookingSteps({ ...facts, state }, viewer, "/trips/booking", "booking");

describe("booking conversation guidance", () => {
  it("distinguishes renter work, host approval, and waiting steps", () => {
    expect(steps("pending_partner").find((t) => t.key === "approval")?.status).toBe("waiting");
    expect(steps("pending_partner", "partner")).toMatchObject([{ key: "approve", status: "action" }]);
    expect(steps("confirmed").filter((t) => t.status === "action").map((t) => t.key)).toEqual(["agreement", "drivers_license", "insurance"]);
    expect(steps("confirmed", "partner").find((t) => t.key === "prepare")?.status).toBe("action");
  });
  it("does not offer a pickup check until required driver documents exist", () => {
    expect(steps("ready_for_pickup").find((t) => t.key === "pickup_photos")?.status).toBe("waiting");
    const ready = bookingSteps({ ...facts, state: "ready_for_pickup", agreementSigned: true, documents: ["drivers_license", "insurance"] }, "customer", "/trips/booking", "booking");
    expect(ready.find((t) => t.key === "pickup_photos")).toMatchObject({ status: "action", href: "/trips/booking/pickup-check" });
    expect(ready.filter((t) => t.status === "done")).toHaveLength(3);
  });
  it("keeps return work role-specific and removes requirements from closed bookings", () => {
    expect(steps("active", "partner")).toMatchObject([{ key: "return", href: "/partner/reservations/booking/return" }]);
    expect(steps("active")).toMatchObject([{ title: "Arrange your return" }]);
    for (const state of ["completed", "cancelled", "expired", "declined", "payment_failed", "awaiting_payment"]) expect(steps(state)).toEqual([]);
    expect(bookingSteps({ ...facts, state: "completed", disputePending: true }, "customer", "/trips/booking", "booking")).toMatchObject([{ key: "dispute", status: "waiting" }]);
  });
  it("suggests accurate first replies for requests, ready cars, returns, and completed trips", () => {
    const opening = (state: string) => openingReplies(state, "Toyota RAV4", "#1001", steps(state), steps(state, "partner"));
    expect(opening("pending_partner").customer).toContain("requested");
    expect(opening("confirmed").partner).not.toContain("marked ready");
    expect(opening("ready_for_pickup").partner).toContain("marked ready");
    expect(opening("active").customer).toContain("return");
    expect(opening("completed").customer).toContain("Thanks");
    expect(opening("completed").partner).not.toContain("required steps");
    expect(opening("cancelled").partner).toContain("no longer going ahead");
  });
});

describe("saved inbox pane sizes", () => {
  it("rejects malformed saved values and bounds extreme sizes", () => {
    expect(normalizeInboxLayout({ left: Infinity, right: "huge", split: -100 })).toEqual({ left: 256, right: 280, split: 20 });
    expect(normalizeInboxLayout({ left: 10000, right: 0, split: 500 })).toEqual({ left: 480, right: 220, split: 80 });
  });
  it("preserves at least 320 pixels for chat when saved large panes open on a laptop", () => {
    for (const width of [984, 1240, 1880]) {
      const layout = fitInboxLayout({ left: 480, right: 520, split: 75 }, width);
      expect(width - layout.left - layout.right - 20).toBeGreaterThanOrEqual(320);
      expect(layout.left).toBeGreaterThanOrEqual(180);
      expect(layout.right).toBeGreaterThanOrEqual(220);
    }
  });
});
