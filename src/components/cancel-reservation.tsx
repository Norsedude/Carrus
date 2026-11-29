import { cancelBookingAction } from "@/app/actions/cancel";
import { Notice, btnDanger, cardCls, inputCls } from "@/components/ui";
import { formatCents } from "@/lib/money";
import { formatDateTime } from "@/lib/time";
import type { CancelPreview } from "@/server/booking/cancellation";

const RESULTS: Record<string, { tone: "success" | "warning" | "error"; text: string }> = {
  done: { tone: "success", text: "Reservation cancelled. The car is released and any refund is shown below." },
  confirm: { tone: "warning", text: "Tick the box to confirm the cancellation." },
  reason: { tone: "warning", text: "Give the customer a short reason for cancelling." },
  not_cancellable: { tone: "warning", text: "This reservation can no longer be cancelled." },
  error: { tone: "error", text: "That did not work. Refresh the page and try again." },
};

export function CancelResult({ result }: { result?: string }) {
  if (!result || !RESULTS[result]) return null;
  return <Notice tone={RESULTS[result].tone}><span data-testid="cancel-result">{RESULTS[result].text}</span></Notice>;
}

/** Collapsed "Cancel reservation" panel with the refund preview and a required confirmation. */
export function CancelReservation({
  bookingId,
  back,
  preview,
  timeZone,
  as = "customer",
}: {
  bookingId: string;
  back: string;
  preview: CancelPreview;
  timeZone: string;
  as?: "customer" | "partner";
}) {
  if (!preview.allowed) return null;
  return (
    <details className={`${cardCls} group p-5`}>
      <summary className="cursor-pointer list-none text-sm font-semibold text-red-700 [&::-webkit-details-marker]:hidden">
        Cancel reservation
      </summary>
      <form action={cancelBookingAction} className="mt-4 space-y-3 text-sm">
        <input type="hidden" name="bookingId" value={bookingId} />
        <input type="hidden" name="back" value={back} />
        <input type="hidden" name="as" value={as} />
        {as === "partner" ? (
          <p className="text-gray-700">The customer is refunded in full and notified. Please tell them why.</p>
        ) : preview.free ? (
          <p className="text-gray-700" data-testid="cancel-preview">
            Free cancellation: you get <strong>{formatCents(preview.refundCents)}</strong> back (simulated).
            {" "}Free until {formatDateTime(preview.freeUntil, timeZone)}.
          </p>
        ) : (
          <p className="text-gray-700" data-testid="cancel-preview">
            It is less than 24 hours before pickup, so one day&apos;s rate (<strong>{formatCents(preview.feeCents)}</strong>) is kept.
            You get <strong>{formatCents(preview.refundCents)}</strong> back (simulated).
          </p>
        )}
        <label htmlFor={`reason-${bookingId}`} className="block text-gray-700">
          Reason {as === "partner" ? "(required)" : "(optional)"}
          <input id={`reason-${bookingId}`} name="reason" maxLength={300} required={as === "partner"} className={`${inputCls} mt-1`} />
        </label>
        <label className="flex items-start gap-2 text-gray-800">
          <input type="checkbox" name="confirm" className="mt-0.5 size-4" />
          I understand this cannot be undone.
        </label>
        <button type="submit" className={btnDanger}>Cancel reservation</button>
      </form>
    </details>
  );
}
