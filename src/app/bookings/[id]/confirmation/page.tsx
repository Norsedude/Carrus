import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Inbox } from "lucide-react";
import { CancelReservation, CancelResult, cancelPanelOpen } from "@/components/cancel-reservation";
import { AtPickup, CarAndHost, GetReady, PickupDetails, ReservationCompletion } from "@/components/pickup-prep";
import { PriceBreakdownView } from "@/components/price";
import { Suspense } from "react";
import { TripMessages } from "@/components/trip-messages";
import { BookingChat } from "@/components/booking-chat";
import { TripWeather } from "@/components/trip-weather";
import { InspectionRecord } from "@/components/inspection-record";
import { ReturnSummary } from "@/components/return-summary";
import { Notice, PageShell, StateBadge, btnPrimary, btnSecondary, cardCls } from "@/components/ui";
import { getSessionUser } from "@/lib/auth/session";
import { getNow } from "@/lib/clock";
import { formatCents } from "@/lib/money";
import { DOCUMENT_KINDS, isPrepState, openTaskCount } from "@/lib/pickup-tasks";
import { createAdminClient } from "@/lib/supabase/server";
import { formatDateTime } from "@/lib/time";
import { getCustomerAccess } from "@/server/booking/access";
import { previewCancellation } from "@/server/booking/cancellation";
import { loadPickupPrep } from "@/server/booking/pickup-prep";
import { expirePendingRequests } from "@/server/booking/requests";
import { tripMessages } from "@/server/inbox";
import { chatOpen, getMessages } from "@/server/messages/service";
import { getCharges, getInspections } from "@/server/inspections/service";
import { disputeDeadline, disputeWindowOpen } from "@/server/disputes/rules";
import { getDisputes, hasOpenDispute } from "@/server/disputes/service";
import type { VehicleSnapshot } from "@/server/booking/service";
import type { PriceBreakdown } from "@/server/pricing/pricing";

export const metadata: Metadata = { title: "Your reservation" };

/**
 * Where checkout lands: the reservation, the car and host, pickup place and
 * instructions, and what to sign, upload and do at pickup. Read-only apart from
 * those forms; refreshing never creates anything. Open to the booking's
 * customer, or the guest who booked in this browser (signed cookie).
 */
export default async function ConfirmationPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ cancel?: string; checked?: string; disputed?: string }> }) {
  const { id } = await params;
  const { cancel, checked, disputed } = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  await expirePendingRequests();
  const access = await getCustomerAccess(id);
  if (!access) {
    if (!(await getSessionUser())) redirect(`/login?next=${encodeURIComponent(`/bookings/${id}/confirmation`)}`);
    notFound();
  }
  const { booking, viewer } = access;
  const guest = viewer === "guest";
  const admin = createAdminClient();
  // Guests have no session, so the booking was already authorized above by
  // getCustomerAccess; the privileged client reads its records.
  const [{ data: payments }, prep, messages, inspections, charges, disputes, chat] = await Promise.all([
    admin.from("payments").select("state, amount_cents, provider_ref").eq("booking_id", booking.id).order("created_at"),
    loadPickupPrep(admin, booking),
    tripMessages(admin, { bookingId: booking.id }, booking.customer_id),
    getInspections(admin, admin, booking.id),
    getCharges(admin, booking.id),
    getDisputes(admin, booking.id),
    getMessages(admin, booking.id),
  ]);
  const returnRecord = inspections.find((i) => i.stage === "return");
  const paid = payments?.find((p) => p.state === "succeeded");
  const refunded = payments?.find((p) => p.state === "refunded");
  const state = booking.state;
  const title =
    state === "pending_partner" ? "Request sent to the host" : state === "declined" ? "The host declined this request" : state === "expired" ? "This request expired" : state === "cancelled" ? "This reservation was cancelled" : state === "completed" ? "Your trip is complete" : "Your reservation is confirmed";
  const v = booking.vehicle_snapshot as unknown as VehicleSnapshot;
  const tz = v.timeZone;
  const now = getNow();
  const deadline = disputeDeadline(booking.returned_at);
  const deadlineLabel = deadline ? formatDateTime(deadline.toISOString(), tz) : null;
  const preview = previewCancellation(booking, "customer", now, paid?.amount_cents ?? 0);
  const freeCancelUntil = preview.allowed && now.getTime() <= preview.freeUntil.getTime() ? formatDateTime(preview.freeUntil, tz) : null;
  const open = openTaskCount(prep.tasks);
  const live = !["pending_partner", "declined", "expired", "cancelled"].includes(state);

  return (
    <PageShell title={title} eyebrow={`${v.year} ${v.make} ${v.model}`}>
      <div className="space-y-5">
        <CancelResult result={cancel} />
        {checked === "1" && prep.pickupChecked && <Notice tone="success">Pickup photos saved. Enjoy your trip.</Notice>}
        {disputed && disputes.some((d) => d.reference === disputed) && (
          <Notice tone="success"><span data-testid="dispute-notice">Dispute #{disputed} submitted</span>. The fee is on hold until a Carrus administrator reviews it.</Notice>
        )}
        {state === "cancelled" && (
          <Notice tone="warning" title={`Reservation ${booking.reference}`}>
            <span data-testid="booking-reference" className="sr-only">{booking.reference}</span>
            Cancelled{booking.cancellation_reason ? `: ${booking.cancellation_reason}` : "."} Refunded {formatCents(booking.refund_cents ?? 0)} (simulated)
            {booking.cancellation_fee_cents ? `; one day's rate of ${formatCents(booking.cancellation_fee_cents)} was kept` : ""}.
          </Notice>
        )}
        {state === "pending_partner" && (
          <Notice tone="info" title={`Request ${booking.reference}`}>
            <span data-testid="booking-reference" className="sr-only">{booking.reference}</span>
            The host will accept or decline by {booking.respond_by ? formatDateTime(booking.respond_by, tz) : "within 24 hours"}. If they decline or do not answer, the simulated payment is refunded automatically. You can get your paperwork ready below in the meantime.
          </Notice>
        )}
        {(state === "declined" || state === "expired") && (
          <Notice tone="warning" title={`Request ${booking.reference}`}>
            <span data-testid="booking-reference" className="sr-only">{booking.reference}</span>
            {state === "declined" ? `Declined${booking.decline_reason ? `: ${booking.decline_reason}` : "."}` : "The host did not answer in time."} No reservation was made
            {refunded ? ` and the simulated payment of ${formatCents(refunded.amount_cents)} was refunded.` : "."}
          </Notice>
        )}
        {live && state !== "completed" && (
          <Notice tone="success" title={`Reservation ${booking.reference}`}>
            <span data-testid="booking-reference" className="sr-only">{booking.reference}</span>
            This exact vehicle is reserved for you. Keep this reference for pickup.
            {open > 0 && ` You have ${open} ${open === 1 ? "step" : "steps"} to finish before pickup.`}
            {guest && " Everything is also in your inbox on this device."}
          </Notice>
        )}

        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
          <div className="min-w-0 space-y-5">
            {isPrepState(state) && <ReservationCompletion missing={DOCUMENT_KINDS.filter((k) => !prep.documents.some((d) => d.kind === k))} />}
            {state === "completed" && returnRecord && (
              <>
                <span data-testid="booking-reference" className="sr-only">{booking.reference}</span>
                <ReturnSummary
                  rentalTotalCents={booking.total_cents}
                  returnedAt={booking.returned_at}
                  charges={charges}
                  pickup={inspections.find((i) => i.stage === "pickup")}
                  returned={returnRecord}
                  timeZone={tz}
                  audience="customer"
                  disputes={disputes}
                  dispute={{ href: `/bookings/${booking.id}/dispute`, windowOpen: disputeWindowOpen(booking.returned_at, now), deadline: deadlineLabel }}
                />
                {inspections.map((inspection) => (
                  <InspectionRecord key={inspection.stage} inspection={inspection} timeZone={tz} />
                ))}
              </>
            )}
            <CarAndHost booking={booking} prep={prep} />
            <GetReady booking={booking} prep={prep} pickupCheckHref={`/trips/${booking.id}/pickup-check`} freeCancelUntil={freeCancelUntil} docScope={guest ? "booking" : "profile"} />
            {(live || state === "pending_partner") && state !== "completed" && <PickupDetails booking={booking} prep={prep} />}
            {(live || state === "pending_partner") && state !== "completed" && prep.pickup && (
              <Suspense fallback={null}>
                <TripWeather point={prep.pickup} pickupAt={booking.pickup_at} returnAt={booking.return_at} timeZone={tz} placeLabel={prep.pickup.label} />
              </Suspense>
            )}
            {(live || state === "pending_partner") && state !== "completed" && <AtPickup booking={booking} prep={prep} freeCancelUntil={freeCancelUntil} />}
            <CancelReservation bookingId={booking.id} back={`/bookings/${booking.id}/confirmation`} preview={preview} timeZone={tz} open={cancelPanelOpen(cancel)} />
          </div>
          <aside className="h-fit space-y-4 lg:sticky lg:top-24">
            <div className={`${cardCls} space-y-4 p-5`}>
              <p className="flex items-center gap-2 text-sm text-gray-700">Status: <span data-testid="trip-status"><StateBadge state={hasOpenDispute(disputes) ? "under_review" : booking.state} /></span></p>
              <p className="text-sm text-gray-700">Driver: {booking.contact_name} · {booking.contact_phone}</p>
              <PriceBreakdownView price={booking.price_snapshot as unknown as PriceBreakdown} heading="Price you agreed to" />
              <p className="text-sm text-gray-700" data-testid="payment-line">
                {paid
                  ? `Simulated payment of ${formatCents(paid.amount_cents)} recorded (demo, no real charge). Reference ${paid.provider_ref}.`
                  : "No payment is recorded for this reservation (fixture data)."}
              </p>
            </div>
            <BookingChat bookingId={booking.id} viewer="customer" otherName={v.partnerName || "your host"} messages={chat} open={chatOpen(booking, new Date())} timeZone={tz} />
            <TripMessages messages={messages} timeZone={tz} />
            <div className="flex flex-col gap-2">
              <Link href="/inbox" className={btnSecondary}><Inbox className="size-4" aria-hidden /> Open inbox</Link>
              {guest ? (
                <Link href="/signup" className={btnPrimary}>Create an account to track trips</Link>
              ) : (
                <Link href={`/trips/${booking.id}`} className={btnPrimary}>Trip planner and details</Link>
              )}
            </div>
          </aside>
        </div>
      </div>
    </PageShell>
  );
}
