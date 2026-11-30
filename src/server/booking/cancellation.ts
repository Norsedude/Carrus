// Cancellation policy (D-034, default answer to Q-04). The database function
// cancel_booking is authoritative; this mirror only previews the outcome on
// the page, and a unit test keeps the two in step.

export const FREE_CANCEL_HOURS = 24;
export const CANCELLABLE_STATES = ["pending_partner", "confirmed", "ready_for_pickup"] as const;
export type CancelRole = "customer" | "partner" | "admin";

export type CancelPreview =
  | { allowed: false; reason: string }
  | { allowed: true; feeCents: number; refundCents: number; free: boolean; freeUntil: Date };

export function previewCancellation(
  booking: { state: string; pickup_at: string; total_cents: number; price_snapshot: unknown },
  role: CancelRole,
  now: Date,
  paidCents = booking.total_cents,
): CancelPreview {
  if (!(CANCELLABLE_STATES as readonly string[]).includes(booking.state)) {
    return {
      allowed: false,
      reason:
        booking.state === "active"
          ? "This trip has started. Contact the host to end it early."
          : booking.state === "cancelled"
            ? "This reservation is already cancelled."
            : "This reservation can no longer be cancelled.",
    };
  }
  const freeUntil = new Date(new Date(booking.pickup_at).getTime() - FREE_CANCEL_HOURS * 3600_000);
  const late = role === "customer" && booking.state !== "pending_partner" && now.getTime() > freeUntil.getTime();
  const daily = Number((booking.price_snapshot as { dailyRateCents?: number } | null)?.dailyRateCents ?? 0);
  const feeCents = late ? Math.min(Math.max(daily, 0), booking.total_cents) : 0;
  return { allowed: true, feeCents, refundCents: Math.max(paidCents - feeCents, 0), free: feeCents === 0, freeUntil };
}

/**
 * Carrus Fleet (external) orders: same policy, mirrored by cancel_external_order.
 * Only a confirmed order whose pickup time has not passed can be cancelled.
 */
export function previewOrderCancellation(
  order: { state: string; pickup_at: string; total_cents: number; listing_snapshot: unknown },
  now: Date,
): CancelPreview {
  if (order.state === "cancelled") return { allowed: false, reason: "This reservation is already cancelled." };
  if (order.state !== "confirmed") return { allowed: false, reason: "This reservation can no longer be cancelled." };
  if (now.getTime() >= new Date(order.pickup_at).getTime()) {
    return { allowed: false, reason: "This trip has started, so it can no longer be cancelled." };
  }
  const freeUntil = new Date(new Date(order.pickup_at).getTime() - FREE_CANCEL_HOURS * 3600_000);
  const daily = Number((order.listing_snapshot as { dailyRateCents?: number } | null)?.dailyRateCents ?? 0);
  const feeCents = now.getTime() > freeUntil.getTime() ? Math.min(Math.max(daily, 0), order.total_cents) : 0;
  return { allowed: true, feeCents, refundCents: Math.max(order.total_cents - feeCents, 0), free: feeCents === 0, freeUntil };
}
