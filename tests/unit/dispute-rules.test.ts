import { describe, expect, it } from "vitest";
import { DISPUTE_MESSAGES, checkReason, disputeDeadline, disputeWindowOpen, isChargeKind } from "@/server/disputes/rules";

const DAY = 86_400_000;
const returnedAt = "2027-03-05T18:00:00.000Z";
const after = (ms: number) => new Date(new Date(returnedAt).getTime() + ms);

describe("dispute window: 7 days from the return", () => {
  it("is open 3 days after the return (TC-DS01)", () => {
    expect(disputeWindowOpen(returnedAt, after(3 * DAY))).toBe(true);
  });
  it("is still open at exactly 7 days", () => {
    expect(disputeWindowOpen(returnedAt, after(7 * DAY))).toBe(true);
  });
  it("has ended a moment after 7 days, and at 8 days (TC-DS04)", () => {
    expect(disputeWindowOpen(returnedAt, after(7 * DAY + 1000))).toBe(false);
    expect(disputeWindowOpen(returnedAt, after(8 * DAY))).toBe(false);
  });
  it("is closed when the car was never returned", () => {
    expect(disputeWindowOpen(null, after(0))).toBe(false);
    expect(disputeDeadline(null)).toBeNull();
  });
  it("gives the deadline", () => {
    expect(disputeDeadline(returnedAt)?.toISOString()).toBe("2027-03-12T18:00:00.000Z");
  });
});

describe("dispute reason: at least 10 characters (TC-DS03)", () => {
  it("refuses a blank reason and \"short\"", () => {
    expect(checkReason("")).toEqual({ ok: false, message: DISPUTE_MESSAGES.reason });
    expect(checkReason("short")).toEqual({ ok: false, message: "Enter a reason (at least 10 characters)." });
  });
  it("does not count spaces at either end", () => {
    expect(checkReason("    short     ").ok).toBe(false);
    expect(checkReason("  0123456789  ")).toEqual({ ok: true, reason: "0123456789" });
  });
  it("accepts the TC-DS01 reason and refuses more than 1,000 characters", () => {
    expect(checkReason("The interior was clean at return; see my photos.").ok).toBe(true);
    expect(checkReason("x".repeat(1001))).toEqual({ ok: false, message: DISPUTE_MESSAGES.reasonTooLong });
  });
});

describe("disputable charges", () => {
  it("are the fuel and cleaning fees", () => {
    expect(isChargeKind("cleaning")).toBe(true);
    expect(isChargeKind("fuel")).toBe(true);
    expect(isChargeKind("damage")).toBe(false);
  });
});
