import { describe, expect, it } from "vitest";
import { chatOpen, checkMessage } from "@/server/messages/service";

const now = new Date("2027-03-10T12:00:00Z");
const DAY = 86_400_000;
const ago = (days: number) => new Date(now.getTime() - days * DAY).toISOString();

describe("chat message rules", () => {
  it("trims a message and refuses a blank one", () => {
    expect(checkMessage("  Can I pick up at 9?  ")).toEqual({ ok: true, body: "Can I pick up at 9?" });
    expect(checkMessage("   ")).toEqual({ ok: false, message: "Write a message first." });
  });
  it("allows 2,000 characters and refuses more", () => {
    expect(checkMessage("x".repeat(2000)).ok).toBe(true);
    expect(checkMessage("x".repeat(2001))).toEqual({ ok: false, message: "Keep messages under 2,000 characters." });
  });
});

describe("when a reservation's chat is open", () => {
  const b = (state: string, returnedDaysAgo: number | null = null) => ({ state, returned_at: returnedDaysAgo === null ? null : ago(returnedDaysAgo), return_at: ago(0) });
  it("is open for requests and upcoming or active trips", () => {
    for (const state of ["pending_partner", "confirmed", "ready_for_pickup", "active"]) expect(chatOpen(b(state), now)).toBe(true);
  });
  it("stays open for 30 days after the return", () => {
    expect(chatOpen(b("completed", 3), now)).toBe(true);
    expect(chatOpen(b("completed", 31), now)).toBe(false);
  });
  it("is closed for reservations that did not go ahead", () => {
    for (const state of ["cancelled", "declined", "expired", "payment_failed"]) expect(chatOpen(b(state), now)).toBe(false);
  });
});
