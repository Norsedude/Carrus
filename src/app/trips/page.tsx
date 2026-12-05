import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight, CalendarDays, ClipboardList, MapPin, Navigation } from "lucide-react";
import { VehicleImage } from "@/components/brand";
import { KeyArt } from "@/components/illustrations";
import { TripsMap } from "@/components/trips-map";
import { Badge, PageShell, StateBadge, btnPrimary, btnSecondary, cardCls } from "@/components/ui";
import { getSessionUser } from "@/lib/auth/session";
import { getNow } from "@/lib/clock";
import { readGuestAccess } from "@/lib/guest-access";
import { formatCents } from "@/lib/money";
import { DOCUMENT_KINDS, isPrepState, openTaskCount, prepTasks } from "@/lib/pickup-tasks";
import { createAdminClient, createClient } from "@/lib/supabase/server";
import { formatDateTime } from "@/lib/time";
import { CANCELLABLE_STATES, previewOrderCancellation } from "@/server/booking/cancellation";
import { BOOKED_ORDER_STATES, listingOf, orderHref, orderReference, orderTasks } from "@/server/booking/external-trip";
import { orderDocumentKinds } from "@/server/booking/pickup-prep";
import { expirePendingRequests } from "@/server/booking/requests";
import type { VehicleSnapshot } from "@/server/booking/service";
import { paperworkFor } from "@/server/inbox";

export const metadata: Metadata = { title: "My trips" };

const DONE = ["cancelled", "declined", "expired", "completed", "payment_failed"];

type Trip = {
  id: string;
  href: string;
  conversationHref: string | null;
  reference: string;
  state: string;
  name: string;
  make: string;
  model: string;
  vehicleType: VehicleSnapshot["vehicleType"];
  color: string;
  photoUrl: string | null;
  pickupAt: string;
  returnAt: string;
  timeZone: string;
  locationLabel: string;
  coords: { lat: number; lng: number } | null;
  totalCents: number;
  todo: number;
  /** Booked, but the license or insurance is not on file yet (reservation incomplete). */
  docsNeeded: boolean;
  /** Opens the trip's cancel panel, while it can still be cancelled. */
  cancelHref: string | null;
  upcoming: boolean;
};

function countdown(pickupAt: string, returnAt: string, now: number): string {
  const ms = new Date(pickupAt).getTime() - now;
  if (ms <= 0) return new Date(returnAt).getTime() > now ? "Under way" : "Finished";
  const days = Math.floor(ms / 86_400_000);
  if (days >= 1) return `In ${days} day${days === 1 ? "" : "s"}`;
  const hours = Math.max(1, Math.round(ms / 3_600_000));
  return `In ${hours} hour${hours === 1 ? "" : "s"}`;
}

const BOOKING_FIELDS = "id, reference, state, pickup_at, return_at, total_cents, vehicle_snapshot, vehicle_id, customer_id";

/**
 * Signed-in renters see all their reservations. Guests (no account) see the
 * ones made in this browser, the same set their guest inbox shows.
 */
export default async function TripsPage() {
  const user = await getSessionUser();
  await expirePendingRequests();
  const admin = createAdminClient();
  const guestIds = user ? null : await readGuestAccess();
  const [{ data }, { data: orderData }] = user
    ? await (async () => {
        const db = await createClient();
        return Promise.all([
          db.from("bookings").select(BOOKING_FIELDS).eq("customer_id", user.id).order("pickup_at", { ascending: true }),
          db.from("external_demo_orders").select("*").eq("customer_id", user.id).in("state", BOOKED_ORDER_STATES).order("pickup_at", { ascending: true }),
        ]);
      })()
    : await Promise.all([
        guestIds!.bookings.length ? admin.from("bookings").select(BOOKING_FIELDS).in("id", guestIds!.bookings) : Promise.resolve({ data: [] }),
        guestIds!.orders.length ? admin.from("external_demo_orders").select("*").in("id", guestIds!.orders).in("state", BOOKED_ORDER_STATES) : Promise.resolve({ data: [] }),
      ]);
  const bookings = data ?? [];
  const orders = orderData ?? [];
  const now = getNow();
  const nowMs = now.getTime();
  const tripHref = (id: string) => (user ? `/trips/${id}` : `/bookings/${id}/confirmation`);

  // Pickup coordinates and checklists for the customer's own reservations.
  const ids = [...new Set(bookings.map((b) => b.vehicle_id))];
  const [{ data: cars }, paperwork, orderDocs] = await Promise.all([
    ids.length ? admin.from("vehicles").select("id, latitude, longitude").in("id", ids) : Promise.resolve({ data: [] as { id: string; latitude: number; longitude: number }[] }),
    paperworkFor(admin, bookings),
    orderDocumentKinds(admin, orders),
  ]);
  const coords = new Map((cars ?? []).map((c) => [c.id, { lat: c.latitude, lng: c.longitude }]));

  const trips: Trip[] = [
    ...bookings.map((b): Trip => {
      const v = b.vehicle_snapshot as unknown as VehicleSnapshot;
      const tasks = prepTasks({ state: b.state, agreementSigned: paperwork.signed.has(b.id), documents: paperwork.docs.get(b.id) ?? [], pickupChecked: paperwork.checked.has(b.id) });
      return {
        id: b.id, href: tripHref(b.id), conversationHref: `/inbox/${b.id}`, reference: b.reference, state: b.state,
        name: `${v.year} ${v.make} ${v.model}`, make: v.make, model: v.model, vehicleType: v.vehicleType, color: v.color, photoUrl: v.photoUrl ?? null,
        pickupAt: b.pickup_at, returnAt: b.return_at, timeZone: v.timeZone, locationLabel: v.locationLabel, coords: coords.get(b.vehicle_id) ?? null,
        totalCents: b.total_cents, todo: openTaskCount(tasks),
        docsNeeded: isPrepState(b.state) && (paperwork.docs.get(b.id) ?? []).length < DOCUMENT_KINDS.length,
        upcoming: new Date(b.return_at).getTime() >= nowMs && !DONE.includes(b.state),
        cancelHref: (CANCELLABLE_STATES as readonly string[]).includes(b.state) ? `${tripHref(b.id)}?cancel=open#cancel` : null,
      };
    }),
    ...orders.map((o): Trip => {
      const l = listingOf(o);
      const cancelled = o.state === "cancelled";
      const upcoming = !cancelled && new Date(o.return_at).getTime() >= nowMs;
      return {
        id: o.id, href: orderHref(o.id), conversationHref: null, reference: orderReference(o), state: cancelled ? "cancelled" : upcoming ? (new Date(o.pickup_at).getTime() <= nowMs ? "active" : "confirmed") : "completed",
        name: `${l.year} ${l.make} ${l.model}`, make: l.make, model: l.model, vehicleType: l.vehicleType, color: l.color, photoUrl: l.photoUrl,
        pickupAt: o.pickup_at, returnAt: o.return_at, timeZone: l.timeZone, locationLabel: l.locationLabel, coords: l.coordinates,
        totalCents: o.total_cents, todo: cancelled ? 0 : openTaskCount(orderTasks(o, orderDocs.get(o.id) ?? [], now)), upcoming,
        docsNeeded: !cancelled && new Date(o.pickup_at).getTime() > nowMs && (orderDocs.get(o.id) ?? []).length < DOCUMENT_KINDS.length,
        cancelHref: previewOrderCancellation(o, now).allowed ? `${orderHref(o.id)}?cancel=open#cancel` : null,
      };
    }),
  ];
  const upcoming = trips.filter((t) => t.upcoming).sort((a, b) => a.pickupAt.localeCompare(b.pickupAt));
  const past = trips.filter((t) => !t.upcoming).sort((a, b) => b.pickupAt.localeCompare(a.pickupAt));
  const points = upcoming.flatMap((t) => (t.coords ? [{ ...t.coords, label: `${t.make} ${t.model} · ${t.locationLabel}`, kind: "pickup" as const }] : []));

  const card = (t: Trip, dim = false) => (
    <li key={t.id} data-testid="trip-row" data-reference={t.reference} className={`${cardCls} lift group flex h-full flex-col overflow-hidden ${dim ? "opacity-80" : ""}`}>
      <Link href={t.href} className="flex flex-1 flex-col" aria-label={`${t.name}, reservation ${t.reference}`}>
        <div className="relative">
          <VehicleImage photoUrl={t.photoUrl} name={`${t.make} ${t.model}`} type={t.vehicleType} color={t.color} className="photo-luxe aspect-[16/9] w-full rounded-none" sizes="(min-width: 1024px) 24rem, 100vw" />
          {!dim && <span className="absolute left-3 top-3 rounded-full bg-black/60 px-2.5 py-1 text-xs font-medium text-snow backdrop-blur">{countdown(t.pickupAt, t.returnAt, nowMs)}</span>}
        </div>
        <div className="flex flex-1 flex-col gap-2 p-4">
          <div className="flex items-start justify-between gap-2">
            <p className="text-lg font-semibold text-gray-900">{t.name}</p>
            <ArrowUpRight className="size-4 shrink-0 text-gray-400 transition-all duration-500 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-gray-900" aria-hidden />
          </div>
          <p className="flex flex-wrap items-center gap-2">
            <StateBadge state={t.state} />
            {!dim && t.docsNeeded && <span data-testid="docs-needed"><Badge tone="amber">Documents needed</Badge></span>}
            {!dim && t.todo > 0 && <Badge tone="amber"><ClipboardList className="mr-1 inline size-3" aria-hidden />{t.todo} to do</Badge>}
          </p>
          <p className="flex items-start gap-1.5 text-sm text-gray-600">
            <CalendarDays className="mt-0.5 size-4 shrink-0" aria-hidden />
            <span>{formatDateTime(t.pickupAt, t.timeZone)}<span className="block text-gray-500">to {formatDateTime(t.returnAt, t.timeZone)}</span></span>
          </p>
          <p className="flex items-center gap-1.5 text-sm text-gray-600"><MapPin className="size-4 shrink-0" aria-hidden /><span className="truncate">{t.locationLabel}</span></p>
          <p className="mt-auto flex items-baseline justify-between border-t hairline pt-3 text-sm text-gray-500">
            {t.reference}
            <span className="font-display text-lg font-semibold tabular-nums text-gray-900">{formatCents(t.totalCents)}</span>
          </p>
        </div>
      </Link>
      {t.conversationHref && <div className="border-t hairline p-3"><Link href={t.conversationHref} className={`${btnSecondary} w-full justify-center text-sm`}>Open conversation</Link></div>}
      {!dim && (
        <div className="flex flex-col gap-2 border-t hairline p-3">
          <div className="flex gap-2">
            <Link href={t.href} className={`${btnSecondary} flex-1 justify-center px-3 text-sm`}>Details</Link>
            {t.coords && (
              <Link href={`${t.href}#directions`} className={`${btnPrimary} flex-1 justify-center px-3 text-sm`} data-testid="trip-directions">
                <Navigation className="size-4" aria-hidden /> Directions
              </Link>
            )}
          </div>
          {/* Own full-width row so it sits centered under the other actions. */}
          {t.cancelHref && (
            <Link href={t.cancelHref} className={`${btnSecondary} w-full justify-center px-3 text-center text-sm text-red-700 hover:border-red-700`} data-testid="trip-cancel" aria-label={`Cancel reservation ${t.reference}`}>
              Cancel reservation
            </Link>
          )}
        </div>
      )}
    </li>
  );

  return (
    <PageShell title="My trips" intro={upcoming.length ? `${upcoming.length} upcoming · open a trip for the pickup map, directions and everything to bring.` : undefined}>
      <Link href="/inbox#conversations" className={`${btnSecondary} mb-6`}>All conversations</Link>
      {trips.length === 0 ? (
        <div className={`${cardCls} flex flex-col items-center p-10 text-center`} data-testid="trips-empty">
          <KeyArt className="h-28 w-44 text-gray-900" />
          <p className="mt-4 max-w-md text-gray-600">
            {user ? "You have no reservations yet." : "Reservations you make as a guest on this device show up here. Sign in to see the trips on your account."}
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <Link href="/#search" className={btnPrimary}>Search vehicles</Link>
            {!user && <Link href="/login?next=%2Ftrips" className={btnSecondary}>Sign in</Link>}
          </div>
        </div>
      ) : (
        <div className="space-y-10">
          {!user && (
            <p className="rounded-2xl border border-dashed border-gray-300 p-4 text-sm text-gray-600" data-testid="guest-trips-note">
              Guest trips booked on this device. <Link href="/signup" className="font-medium text-gray-900 underline underline-offset-4">Create an account</Link> to keep your details, license and insurance on file for faster bookings.
            </p>
          )}
          {points.length > 0 && <TripsMap points={points} />}
          <section aria-labelledby="upcoming-heading">
            <h2 id="upcoming-heading" className="mb-4 text-2xl">Upcoming and current</h2>
            {upcoming.length ? <ul className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">{upcoming.map((t) => card(t))}</ul> : <p className="text-sm text-gray-600">Nothing upcoming.</p>}
          </section>
          {past.length > 0 && (
            <section aria-labelledby="past-heading">
              <h2 id="past-heading" className="mb-4 text-2xl">Past and cancelled</h2>
              <ul className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">{past.map((t) => card(t, true))}</ul>
            </section>
          )}
        </div>
      )}
    </PageShell>
  );
}
