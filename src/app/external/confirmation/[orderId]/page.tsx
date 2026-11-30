import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { BadgeCheck, CalendarDays, CreditCard, ExternalLink, Inbox, MapPin } from "lucide-react";
import { Avatar } from "@/components/avatar";
import { CancelReservation, CancelResult, cancelPanelOpen } from "@/components/cancel-reservation";
import { VehicleImage } from "@/components/brand";
import { PhotoCredit } from "@/components/photo-credit";
import { DriverDocuments, PickupPanel, PickupSteps, ReservationCompletion } from "@/components/pickup-prep";
import { DOCUMENT_KINDS } from "@/lib/pickup-tasks";
import { Suspense } from "react";
import { TripMessages } from "@/components/trip-messages";
import { TripWeather } from "@/components/trip-weather";
import { Badge, Notice, PageShell, btnPrimary, btnSecondary, cardCls } from "@/components/ui";
import { getSessionUser } from "@/lib/auth/session";
import { getNow } from "@/lib/clock";
import { formatCents } from "@/lib/money";
import { createAdminClient } from "@/lib/supabase/server";
import { formatDateTime } from "@/lib/time";
import { getOrderAccess, isOwnFleet, listingOf, orderHostName, orderPickup, orderReference, orderTasks } from "@/server/booking/external-trip";
import { previewOrderCancellation } from "@/server/booking/cancellation";
import { loadOrderDocuments } from "@/server/booking/pickup-prep";
import { tripMessages } from "@/server/inbox";

export const metadata: Metadata = { title: "Your reservation" };

/** Price line labels without internal wording. */
const lineLabel = (label: string) => label.replace(/\bdemo\s+/gi, "").replace(/^./, (c) => c.toUpperCase());

/**
 * Where checkout lands for Carrus Fleet (and partner-feed) reservations, and
 * the trip page for them afterwards: the car, the booking, documents, pickup
 * place with directions, what to do at pickup, the price and messages. Open to
 * the order's customer, or the guest whose browser made it.
 */
export default async function ExternalReservationPage({ params, searchParams }: { params: Promise<{ orderId: string }>; searchParams: Promise<{ cancel?: string }> }) {
  const { orderId } = await params;
  const { cancel } = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(orderId)) notFound();
  const access = await getOrderAccess(orderId);
  if (!access) {
    if (!(await getSessionUser())) redirect(`/login?next=${encodeURIComponent(`/external/confirmation/${orderId}`)}`);
    notFound();
  }
  const { order, viewer } = access;
  const guest = viewer === "guest";
  const admin = createAdminClient();
  const l = listingOf(order);
  const tz = l.timeZone;
  const [documents, messages] = await Promise.all([loadOrderDocuments(admin, order), tripMessages(admin, { orderId: order.id }, order.customer_id)]);
  const now = getNow();
  const cancelled = order.state === "cancelled";
  const tasks = cancelled ? [] : orderTasks(order, documents.map((d) => d.kind), now);
  const open = tasks.filter((t) => !t.done).length;
  const done = tasks.length - open;
  const upcoming = !cancelled && new Date(order.return_at).getTime() >= now.getTime();
  const cancelPreview = previewOrderCancellation(order, now);
  const started = new Date(order.pickup_at).getTime() <= now.getTime();
  const ref = orderReference(order);
  const pickup = orderPickup(order);
  const host = orderHostName(order);
  const own = isOwnFleet(order);
  const days = l.price.billableDays;
  const freeUntil = new Date(new Date(order.pickup_at).getTime() - 24 * 3_600_000);
  const freeCancelUntil = upcoming && now.getTime() < freeUntil.getTime() ? formatDateTime(freeUntil, tz) : null;
  const facts = [l.vehicleType, `${l.seats} seats`, l.transmission, l.color].filter(Boolean);
  const title = cancelled ? "This reservation was cancelled" : !upcoming ? "Trip completed" : started ? "Your trip is under way" : "Your reservation is confirmed";

  return (
    <PageShell title={title} eyebrow={`${l.year} ${l.make} ${l.model}`}>
      <div className="space-y-5">
        <CancelResult result={cancel} />
        {cancelled && (
          <Notice tone="info" title={`Reservation ${ref} cancelled`}>
            <span data-testid="order-cancelled">
              Cancelled on {formatDateTime(order.cancelled_at ?? order.created_at, tz)}.{" "}
              {(order.cancellation_fee_cents ?? 0) > 0
                ? `One day's rate (${formatCents(order.cancellation_fee_cents ?? 0)}) was kept because it was less than 24 hours before pickup, and ${formatCents(order.refund_cents ?? 0)} was refunded to your card (simulated).`
                : `You were refunded ${formatCents(order.refund_cents ?? order.total_cents)} in full (simulated).`}
            </span>
          </Notice>
        )}
        {upcoming && (
          <Notice tone="success" title={`Reservation ${ref}`}>
            <span data-testid="booking-reference" className="sr-only">{ref}</span>
            Your car is reserved. Keep this reference for pickup.
            {open > 0 && ` You have ${open} ${open === 1 ? "step" : "steps"} to finish before pickup.`}
            {guest && " Everything is also in your inbox on this device."}
          </Notice>
        )}

        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
          <div className="min-w-0 space-y-5">
            {upcoming && !started && <ReservationCompletion missing={DOCUMENT_KINDS.filter((k) => !documents.some((d) => d.kind === k))} />}
            {/* Car and host */}
            <section className={`${cardCls} grid overflow-hidden md:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]`} aria-labelledby="car-heading" data-testid="car-and-host">
              <div className="relative">
                <VehicleImage photoUrl={l.photoUrl} name={`${l.make} ${l.model}`} type={l.vehicleType} color={l.color} className="photo-luxe aspect-[16/10] h-full w-full rounded-none" sizes="(min-width: 768px) 30rem, 100vw" />
              </div>
              <div className="flex flex-col gap-5 p-5 sm:p-6">
                <div>
                  <p className="text-xs font-medium uppercase tracking-[0.14em] text-gray-500">Your car</p>
                  <h2 id="car-heading" className="mt-1 text-2xl">{l.year} {l.make} {l.model}</h2>
                  <ul className="mt-3 flex flex-wrap gap-1.5">
                    {facts.map((f) => <li key={f}><Badge>{f}</Badge></li>)}
                    <li><Badge tone="blue">{l.exactMatch ? `Listing ${l.publicCode}` : "Or similar"}</Badge></li>
                  </ul>
                  <PhotoCredit credit={l.photoCredit} className="mt-3 break-words" />
                </div>
                <div className="border-t hairline pt-5" data-testid="host-card">
                  <p className="text-xs font-medium uppercase tracking-[0.14em] text-gray-500">Rented from</p>
                  <div className="mt-2 flex items-center gap-3">
                    <Avatar url={null} name={host} className="size-12 text-lg" />
                    <div className="min-w-0">
                      <p className="flex flex-wrap items-center gap-1.5 font-semibold text-gray-900">
                        {host}
                        {own && <span className="inline-flex items-center gap-1 text-xs font-medium text-accent"><BadgeCheck className="size-4" aria-hidden /> Verified</span>}
                      </p>
                      <p className="text-sm text-gray-600">{own ? "Carrus-managed fleet · pickup at a staffed location" : "Rental company"}</p>
                    </div>
                  </div>
                </div>
              </div>
            </section>

            {/* Booking details */}
            <section className={`${cardCls} p-5 sm:p-6`} aria-labelledby="details-heading" data-testid="booking-details">
              <h2 id="details-heading" className="text-2xl">Booking details</h2>
              <dl className="mt-4 grid gap-x-6 gap-y-4 text-sm sm:grid-cols-2">
                {[
                  ["Reference", ref],
                  ["Status", cancelled ? "Cancelled" : !upcoming ? "Completed" : started ? "Under way" : "Confirmed"],
                  ["Pickup", formatDateTime(order.pickup_at, tz)],
                  ["Return", formatDateTime(order.return_at, tz)],
                  ["Length", `${days} day${days === 1 ? "" : "s"}`],
                  ["Pickup location", pickup.label],
                  ["Driver", order.contact_name ?? "—"],
                  ["Phone", order.contact_phone ?? "—"],
                  ["Booked", order.confirmed_at ? formatDateTime(order.confirmed_at, tz) : formatDateTime(order.created_at, tz)],
                ].map(([k, v]) => (
                  <div key={k} className="border-b hairline pb-3">
                    <dt className="text-xs uppercase tracking-[0.12em] text-gray-500">{k}</dt>
                    <dd className="mt-0.5 font-medium text-gray-900">{v}</dd>
                  </div>
                ))}
              </dl>
            </section>

            {/* Documents */}
            {tasks.length > 0 && (
              <section id="get-ready" className={`${cardCls} scroll-mt-28 p-5 sm:p-6`} aria-labelledby="ready-heading" data-testid="get-ready">
                <div className="flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <h2 id="ready-heading" className="text-2xl">Get ready for pickup</h2>
                    <p className="mt-1 text-sm text-gray-600">Required before pickup. Saved to your profile, so you only do this once.</p>
                  </div>
                  <p className="text-sm font-medium text-gray-900" data-testid="ready-progress">{done} of {tasks.length} done</p>
                </div>
                <div className="mb-5 mt-3 h-1.5 overflow-hidden rounded-full bg-gray-100" aria-hidden>
                  <div className="h-full rounded-full bg-accent transition-[width] duration-700" style={{ width: `${(done / tasks.length) * 100}%` }} />
                </div>
                <DriverDocuments documents={documents} timeZone={tz} orderId={guest ? order.id : undefined} />
              </section>
            )}

            {upcoming && <PickupPanel pickup={pickup} pickupAt={order.pickup_at} returnAt={order.return_at} timeZone={tz} />}
            {upcoming && (
              <Suspense fallback={null}>
                <TripWeather point={pickup} pickupAt={order.pickup_at} returnAt={order.return_at} timeZone={tz} placeLabel={pickup.label} />
              </Suspense>
            )}
            {upcoming && !started && (
              <PickupSteps locationLabel={pickup.label} pickupAt={order.pickup_at} returnAt={order.return_at} timeZone={tz} freeCancelUntil={freeCancelUntil} verifiedHost={own} who="counter" />
            )}
            <CancelReservation orderId={order.id} preview={cancelPreview} timeZone={tz} open={cancelPanelOpen(cancel)} />
          </div>

          <aside className="h-fit space-y-4 lg:sticky lg:top-24">
            <div className={`${cardCls} space-y-4 p-5`} data-testid="price-card">
              <h2 className="text-lg font-semibold text-gray-900">Price</h2>
              <dl className="space-y-2 text-sm">
                {l.price.lines.map((line) => (
                  <div key={line.code} className="flex justify-between gap-3 text-gray-700"><dt>{lineLabel(line.label)}</dt><dd className="tabular-nums">{formatCents(line.cents)}</dd></div>
                ))}
                <div className="flex justify-between gap-3 border-t hairline pt-2 text-base font-semibold text-gray-900"><dt>Total</dt><dd className="tabular-nums">{formatCents(order.total_cents)}</dd></div>
              </dl>
              <p className="flex items-start gap-2 rounded-2xl bg-gray-50 p-3 text-sm text-gray-700" data-testid="payment-line">
                <CreditCard className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden />
                <span>Paid {formatCents(order.total_cents)} with Visa •••• {order.card_last4 ?? "4242"}{order.confirmed_at ? ` on ${formatDateTime(order.confirmed_at, tz)}` : ""}.</span>
              </p>
              {cancelled && (
                <dl className="space-y-1 text-sm" data-testid="refund-lines">
                  {(order.cancellation_fee_cents ?? 0) > 0 && (
                    <div className="flex justify-between gap-3 text-gray-700"><dt>Cancellation fee (one day)</dt><dd className="tabular-nums">{formatCents(order.cancellation_fee_cents ?? 0)}</dd></div>
                  )}
                  <div className="flex justify-between gap-3 font-semibold text-gray-900"><dt>Refunded</dt><dd className="tabular-nums">{formatCents(order.refund_cents ?? 0)}</dd></div>
                </dl>
              )}
              <ul className="space-y-1.5 text-sm text-gray-600">
                <li className="flex gap-2"><CalendarDays className="mt-0.5 size-4 shrink-0" aria-hidden />{cancelled ? "Cancelled. Nothing more is due." : own ? (freeCancelUntil ? `Free cancellation until ${freeCancelUntil}.` : "Within 24 hours of pickup, cancelling keeps one day's rate.") : l.cancellationPolicy}</li>
                <li className="flex gap-2"><MapPin className="mt-0.5 size-4 shrink-0" aria-hidden />Pickup and return at {pickup.label}.</li>
              </ul>
              {!own && /^https:\/\//.test(order.source_url) && (
                <a href={order.source_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-sm font-medium text-gray-900 underline underline-offset-4">
                  {order.provider_name} listing <ExternalLink className="size-3.5" aria-hidden />
                </a>
              )}
            </div>
            <TripMessages messages={messages} timeZone={tz} />
            <div className="flex flex-col gap-2">
              <Link href="/inbox" className={btnSecondary}><Inbox className="size-4" aria-hidden /> Open inbox</Link>
              {guest ? (
                <Link href="/signup" className={btnPrimary}>Create an account to track trips</Link>
              ) : (
                <Link href="/trips" className={btnPrimary}>All my trips</Link>
              )}
            </div>
          </aside>
        </div>
      </div>
    </PageShell>
  );
}
