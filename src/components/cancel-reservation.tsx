import { cancelBookingAction, cancelOrderAction } from "@/app/actions/cancel";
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

/** The panel stays open when linked to it, or when the form needs another try. */
export const cancelPanelOpen = (cancel?: string) => cancel === "open" || cancel === "confirm" || cancel === "reason";

export function CancelResult({ result }: { result?: string }) {
  if (!result || !RESULTS[result]) return null;
  return <Notice tone={RESULTS[result].tone}><span data-testid="cancel-result">{RESULTS[result].text}</span></Notice>;
}

/**
 * "Cancel reservation" panel with the refund preview and a required
 * confirmation. Pass `bookingId` for a Carrus booking or `orderId` for a
 * Carrus Fleet reservation. Opens on its own when linked with ?cancel=open#cancel.
 */
export function CancelReservation({
  bookingId,
  orderId,
  back = "",
  preview,
  timeZone,
  as = "customer",
  open = false,
}: {
  bookingId?: string;
  orderId?: string;
  back?: string;
  preview: CancelPreview;
  timeZone: string;
  as?: "customer" | "partner" | "admin";
  open?: boolean;
}) {
  if (!preview.allowed) return null;
  const id = bookingId ?? orderId ?? "";
  return (
    <details id="cancel" open={open} className={`${cardCls} group scroll-mt-28 p-5`} data-testid="cancel-panel">
      <summary className="cursor-pointer list-none text-sm font-semibold text-red-700 [&::-webkit-details-marker]:hidden">
        Cancel reservation
        {as === "customer" && (
          <span className="ml-2 font-normal text-gray-600">
            {preview.free ? `· free until ${formatDateTime(preview.freeUntil, timeZone)}` : `· ${formatCents(preview.feeCents)} fee`}
          </span>
        )}
      </summary>
      <form action={orderId ? cancelOrderAction : cancelBookingAction} className="mt-4 space-y-3 text-sm">
        {orderId ? (
          <input type="hidden" name="orderId" value={orderId} />
        ) : (
          <>
            <input type="hidden" name="bookingId" value={bookingId} />
            <input type="hidden" name="back" value={back} />
            <input type="hidden" name="as" value={as} />
          </>
        )}
        {as === "partner" || as === "admin" ? (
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
        <label htmlFor={`reason-${id}`} className="block text-gray-700">
          Reason {as === "customer" ? "(optional)" : "(required)"}
          <input id={`reason-${id}`} name="reason" maxLength={300} required={as !== "customer"} className={`${inputCls} mt-1`} />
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
