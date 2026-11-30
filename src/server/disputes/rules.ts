// Dispute rules (F8, TC-DS01 to TC-DS04). The database function file_dispute
// enforces the same rules (supabase/migrations/20261203000001_disputes.sql);
// this copy runs first so the form can explain a problem without a round trip.

/** Disputes are allowed within 7 days of the return (test data Table 2). */
export const DISPUTE_WINDOW_DAYS = 7;
/** A dispute reason must be at least 10 characters (test data Table 2). */
export const MIN_REASON_LENGTH = 10;
export const MAX_REASON_LENGTH = 1000;

export const DISPUTE_MESSAGES = {
  reason: "Enter a reason (at least 10 characters).",
  reasonTooLong: "Keep the reason under 1,000 characters.",
  windowEnded: "The 7-day dispute window has ended",
  charge: "Choose a fee to dispute",
  alreadyDisputed: "This fee was already disputed",
  decision: "Choose Reverse charge or Keep charge",
} as const;

export const CHARGE_KINDS = ["fuel", "cleaning"] as const;
export type ChargeKind = (typeof CHARGE_KINDS)[number];

const DAY_MS = 86_400_000;

/** The last moment a dispute can be filed, or null if the car was not returned. */
export function disputeDeadline(returnedAt: string | null): Date | null {
  if (!returnedAt) return null;
  const t = new Date(returnedAt).getTime();
  return Number.isNaN(t) ? null : new Date(t + DISPUTE_WINDOW_DAYS * DAY_MS);
}

/** True while a dispute can still be filed (up to and including the deadline). */
export function disputeWindowOpen(returnedAt: string | null, now: Date): boolean {
  const deadline = disputeDeadline(returnedAt);
  return deadline !== null && now.getTime() <= deadline.getTime();
}

/** Trimmed reason, or the message to show. Spaces at either end do not count. */
export function checkReason(raw: string): { ok: true; reason: string } | { ok: false; message: string } {
  const reason = raw.trim();
  if (reason.length < MIN_REASON_LENGTH) return { ok: false, message: DISPUTE_MESSAGES.reason };
  if (reason.length > MAX_REASON_LENGTH) return { ok: false, message: DISPUTE_MESSAGES.reasonTooLong };
  return { ok: true, reason };
}

export const isChargeKind = (s: string): s is ChargeKind => (CHARGE_KINDS as readonly string[]).includes(s);
