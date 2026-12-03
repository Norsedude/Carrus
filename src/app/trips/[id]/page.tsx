import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { CancelReservation, CancelResult, cancelPanelOpen } from "@/components/cancel-reservation";
import { InspectionRecord } from "@/components/inspection-record";
import { AtPickup, CarAndHost, GetReady, PickupDetails, ReservationCompletion } from "@/components/pickup-prep";
import { DOCUMENT_KINDS, isPrepState } from "@/lib/pickup-tasks";
import { ReturnSummary } from "@/components/return-summary";
import { PriceBreakdownView } from "@/components/price";
import { TripPlanner } from "@/components/trip-planner";
import { Suspense } from "react";
import { TripMessages } from "@/components/trip-messages";
import { BookingChat } from "@/components/booking-chat";
import { TripWeather } from "@/components/trip-weather";
import { TripSummary } from "@/components/trip-summary";
import { Notice, PageShell, StateBadge, btnPrimary, cardCls } from "@/components/ui";
import { requireUser } from "@/lib/auth/session";
import { getNow } from "@/lib/clock";
import { formatCents } from "@/lib/money";
import { RATES_AS_OF, nearestMetro } from "@/lib/regional-rates";
import { createAdminClient, createClient } from "@/lib/supabase/server";
import { formatDateTime } from "@/lib/time";
import { previewCancellation } from "@/server/booking/cancellation";
import { loadPickupPrep } from "@/server/booking/pickup-prep";
import { expirePendingRequests } from "@/server/booking/requests";
import type { VehicleSnapshot } from "@/server/booking/service";
import { tripMessages } from "@/server/inbox";
import { chatOpen, getMessages } from "@/server/messages/service";
import { getCharges, getInspections } from "@/server/inspections/service";
import { disputeDeadline, disputeWindowOpen } from "@/server/disputes/rules";
import { getDisputes, hasOpenDispute } from "@/server/disputes/service";
import type { PriceBreakdown } from "@/server/pricing/pricing";

export const metadata: Metadata = { title: "Trip details" };

export default async function TripPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ checked?: string; cancel?: string; disputed?: string }>;
}) {
  const { id } = await params;
  const { checked, cancel, disputed } = await searchParams;
  const user = await requireUser(`/trips/${id}`);
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  await expirePendingRequests();
  const db = await createClient();
  const { data: b } = await db.from("bookings").select("*").eq("id", id).eq("customer_id", user.id).maybeSingle();
  if (!b) notFound();
  const v = b.vehicle_snapshot as unknown as VehicleSnapshot;
  const price = b.price_snapshot as unknown as PriceBreakdown;
  const admin = createAdminClient();
  const [inspections, { data: car }, prep, messages, charges, disputes, chat] = await Promise.all([
    getInspections(db, admin, b.id),
    admin.from("vehicles").select("latitude, longitude").eq("id", b.vehicle_id).maybeSingle(),
    loadPickupPrep(admin, b),
    tripMessages(admin, { bookingId: b.id }, b.customer_id),
    getCharges(db, b.id),
    getDisputes(db, b.id),
    getMessages(db, b.id),
  ]);
  const pickup = inspections.find((i) => i.stage === "pickup");
  const returnRecord = inspections.find((i) => i.stage === "return");
  const now = getNow();
  const deadline = disputeDeadline(b.returned_at);
  const preview = previewCancellation(b, "customer", now);
  const freeCancelUntil = preview.allowed && now.getTime() <= preview.freeUntil.getTime() ? formatDateTime(preview.freeUntil, v.timeZone) : null;
  const start = car ? { label: v.locationLabel, lat: car.latitude, lng: car.longitude } : null;
  const metro = start ? nearestMetro(start) : null;
  const upcoming = !["cancelled", "declined", "expired", "completed", "payment_failed"].includes(b.state);

  return (
    <PageShell title={`${v.year} ${v.make} ${v.model}`} eyebrow={`Reservation ${b.reference}`}>
      <p className="-mt-4 mb-6 text-sm">
        <Link href="/trips" className="group inline-flex items-center gap-2 font-medium text-gray-700 hover:text-gray-900">
          <ArrowLeft className="size-4 transition-transform duration-500 group-hover:-translate-x-1" aria-hidden /> My trips
        </Link>
      </p>
      <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
        <div className="min-w-0 space-y-5">
          <CancelResult result={cancel} />
          {checked === "1" && pickup && <Notice tone="success">Condition check saved.</Notice>}
          {disputed && disputes.some((d) => d.reference === disputed) && (
            <Notice tone="success"><span data-testid="dispute-notice">Dispute #{disputed} submitted</span>. The fee is on hold until a Carrus administrator reviews it.</Notice>
          )}
          {b.state === "ready_for_pickup" && (
            <Notice tone="success" title="Your vehicle is ready for pickup">
              <p>
                The partner confirmed the vehicle is clean and fully fueled
                {b.ready_at ? ` on ${formatDateTime(b.ready_at, v.timeZone)}` : ""}. When you collect it, record its
                condition with a photo of the exterior, the fuel gauge and the interior.
              </p>
              <p className="mt-3">
                <Link href={`/trips/${b.id}/pickup-check`} className={btnPrimary}>Start condition check</Link>
              </p>
            </Notice>
          )}
          {b.state === "cancelled" && (
            <Notice tone="warning" title="This reservation was cancelled">
              Cancelled by the {b.cancelled_by === "customer" ? "you" : b.cancelled_by === "partner" ? "host" : "Carrus team"}
              {b.cancelled_at ? ` on ${formatDateTime(b.cancelled_at, v.timeZone)}` : ""}
              {b.cancellation_reason ? `: ${b.cancellation_reason}` : "."} Refund: {formatCents(b.refund_cents ?? 0)}
              {b.cancellation_fee_cents ? ` (one day's rate of ${formatCents(b.cancellation_fee_cents)} kept)` : ""}.
            </Notice>
          )}

          {b.state === "completed" && returnRecord && (
            <ReturnSummary
              rentalTotalCents={b.total_cents}
              returnedAt={b.returned_at}
              charges={charges}
              pickup={pickup}
              returned={returnRecord}
              timeZone={v.timeZone}
              audience="customer"
              disputes={disputes}
              dispute={{ href: `/bookings/${b.id}/dispute`, windowOpen: disputeWindowOpen(b.returned_at, now), deadline: deadline ? formatDateTime(deadline.toISOString(), v.timeZone) : null }}
            />
          )}
          <div className={`${cardCls} space-y-4 p-5`}>
            <p className="flex items-center gap-2 text-sm text-gray-700">Status: <span data-testid="trip-status"><StateBadge state={hasOpenDispute(disputes) ? "under_review" : b.state} /></span></p>
            <TripSummary vehicle={v} pickupAt={b.pickup_at} returnAt={b.return_at} />
            <p className="text-sm text-gray-700">Driver: {b.contact_name} · {b.contact_phone}</p>
          </div>
          {isPrepState(b.state) && <ReservationCompletion missing={DOCUMENT_KINDS.filter((k) => !prep.documents.some((d) => d.kind === k))} />}
          <CarAndHost booking={b} prep={prep} />
          <GetReady booking={b} prep={prep} pickupCheckHref={`/trips/${b.id}/pickup-check`} freeCancelUntil={freeCancelUntil} docScope="profile" />
          {upcoming && <PickupDetails booking={b} prep={prep} />}
          {upcoming && prep.pickup && (
            <Suspense fallback={null}>
              <TripWeather point={prep.pickup} pickupAt={b.pickup_at} returnAt={b.return_at} timeZone={v.timeZone} placeLabel={prep.pickup.label} />
            </Suspense>
          )}

          {start && metro && upcoming && (
            <section className={`${cardCls} p-5 sm:p-6`} aria-labelledby="planner-heading">
              <h2 id="planner-heading" className="text-2xl">Plan your trip</h2>
              <p className="mb-5 mt-1 text-sm text-gray-600">Add places you want to drive to and see the miles, time and {/tesla|electric/i.test(`${v.make} ${v.transmission}`) ? "charging" : "gas"} cost.</p>
              <TripPlanner
                storageKey={b.id}
                start={start}
                vehicle={{ make: v.make, model: v.model, vehicleType: v.vehicleType, transmission: v.transmission, fuelType: v.fuelType }}
                days={price.billableDays}
                rentalTotalCents={b.total_cents}
                rates={{ metro: metro.name, gas: metro.gas, homeKwh: metro.homeKwh, fastKwh: metro.fastKwh, asOf: RATES_AS_OF }}
              />
            </section>
          )}

          {upcoming && b.state !== "active" && <AtPickup booking={b} prep={prep} freeCancelUntil={freeCancelUntil} />}
          <section className={`${cardCls} p-5`} aria-labelledby="timeline-heading">
            <h2 id="timeline-heading" className="text-xl">Timeline</h2>
            <ol className="mt-3 space-y-2 border-l-2 border-gray-200 pl-4 text-sm text-gray-700">
              <li>Reservation created on {formatDateTime(b.created_at, v.timeZone)}</li>
              {b.partner_approved_at && <li>Host approved the request on {formatDateTime(b.partner_approved_at, v.timeZone)}</li>}
              {b.ready_at && <li>Vehicle marked ready for pickup on {formatDateTime(b.ready_at, v.timeZone)}</li>}
              {pickup && <li>Pickup condition check saved on {formatDateTime(pickup.acknowledgedAt, v.timeZone)}</li>}
              {b.returned_at && <li>Returned and inspected by the host on {formatDateTime(b.returned_at, v.timeZone)}</li>}
              {disputes.map((d) => (
                <li key={d.id}>
                  Dispute #{d.reference} filed on {formatDateTime(d.createdAt, v.timeZone)}
                  {d.decidedAt ? `; resolved on ${formatDateTime(d.decidedAt, v.timeZone)}` : ""}
                </li>
              ))}
              {b.cancelled_at && <li>Cancelled on {formatDateTime(b.cancelled_at, v.timeZone)}</li>}
            </ol>
          </section>
          {inspections.map((inspection) => (
            <InspectionRecord key={inspection.stage} inspection={inspection} timeZone={v.timeZone} />
          ))}
          <BookingChat bookingId={b.id} viewer="customer" otherName={v.partnerName || "your host"} messages={chat} open={chatOpen(b, new Date())} timeZone={v.timeZone} />
          <CancelReservation bookingId={b.id} back={`/trips/${b.id}`} preview={preview} timeZone={v.timeZone} open={cancelPanelOpen(cancel)} />
        </div>
        <aside className="h-fit space-y-4 lg:sticky lg:top-24">
          <div className={`${cardCls} p-5`}>
            <PriceBreakdownView price={price} heading="Price you agreed to" />
          </div>
          <TripMessages messages={messages} timeZone={v.timeZone} />
        </aside>
      </div>
    </PageShell>
  );
}
