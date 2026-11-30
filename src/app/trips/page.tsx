import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight, CalendarDays, ClipboardList, MapPin, Navigation } from "lucide-react";
import { VehicleImage } from "@/components/brand";
import { KeyArt } from "@/components/illustrations";
import { TripsMap } from "@/components/trips-map";
import { Badge, PageShell, StateBadge, btnPrimary, btnSecondary, cardCls } from "@/components/ui";
import { requireUser } from "@/lib/auth/session";
import { getNow } from "@/lib/clock";
import { formatCents } from "@/lib/money";
import { openTaskCount, prepTasks } from "@/lib/pickup-tasks";
import { createAdminClient, createClient } from "@/lib/supabase/server";
import { formatDateTime } from "@/lib/time";
import { listingOf, orderHref, orderReference, orderTasks } from "@/server/booking/external-trip";
import { profileDocumentKinds } from "@/server/booking/pickup-prep";
import { expirePendingRequests } from "@/server/booking/requests";
import type { VehicleSnapshot } from "@/server/booking/service";
import { paperworkFor } from "@/server/inbox";

export const metadata: Metadata = { title: "My trips" };

const DONE = ["cancelled", "declined", "expired", "completed", "payment_failed"];

type Trip = {
  id: string;
  href: string;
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

export default async function TripsPage() {
  const user = await requireUser("/trips");
  await expirePendingRequests();
  const db = await createClient();
  const admin = createAdminClient();
  const [{ data }, { data: orderData }, profile] = await Promise.all([
    db.from("bookings").select("id, reference, state, pickup_at, return_at, total_cents, vehicle_snapshot, vehicle_id, customer_id").eq("customer_id", user.id).order("pickup_at", { ascending: true }),
    db.from("external_demo_orders").select("*").eq("customer_id", user.id).eq("state", "confirmed").order("pickup_at", { ascending: true }),
    profileDocumentKinds(admin, [user.id]),
  ]);
  const bookings = data ?? [];
  const orders = orderData ?? [];
  const now = getNow();
  const nowMs = now.getTime();

  // Pickup coordinates and checklists for the customer's own reservations.
  const ids = [...new Set(bookings.map((b) => b.vehicle_id))];
  const [{ data: cars }, paperwork] = await Promise.all([
    ids.length ? admin.from("vehicles").select("id, latitude, longitude").in("id", ids) : Promise.resolve({ data: [] as { id: string; latitude: number; longitude: number }[] }),
    paperworkFor(admin, bookings),
  ]);
  const coords = new Map((cars ?? []).map((c) => [c.id, { lat: c.latitude, lng: c.longitude }]));
  const have = profile.get(user.id) ?? [];

  const trips: Trip[] = [
    ...bookings.map((b): Trip => {
      const v = b.vehicle_snapshot as unknown as VehicleSnapshot;
      const tasks = prepTasks({ state: b.state, agreementSigned: paperwork.signed.has(b.id), documents: paperwork.docs.get(b.id) ?? [], pickupChecked: paperwork.checked.has(b.id) });
      return {
        id: b.id, href: `/trips/${b.id}`, reference: b.reference, state: b.state,
        name: `${v.year} ${v.make} ${v.model}`, make: v.make, model: v.model, vehicleType: v.vehicleType, color: v.color, photoUrl: v.photoUrl ?? null,
        pickupAt: b.pickup_at, returnAt: b.return_at, timeZone: v.timeZone, locationLabel: v.locationLabel, coords: coords.get(b.vehicle_id) ?? null,
        totalCents: b.total_cents, todo: openTaskCount(tasks),
        upcoming: new Date(b.return_at).getTime() >= nowMs && !DONE.includes(b.state),
      };
    }),
    ...orders.map((o): Trip => {
      const l = listingOf(o);
      const upcoming = new Date(o.return_at).getTime() >= nowMs;
      return {
        id: o.id, href: orderHref(o.id), reference: orderReference(o), state: upcoming ? (new Date(o.pickup_at).getTime() <= nowMs ? "active" : "confirmed") : "completed",
        name: `${l.year} ${l.make} ${l.model}`, make: l.make, model: l.model, vehicleType: l.vehicleType, color: l.color, photoUrl: l.photoUrl,
        pickupAt: o.pickup_at, returnAt: o.return_at, timeZone: l.timeZone, locationLabel: l.locationLabel, coords: l.coordinates,
        totalCents: o.total_cents, todo: openTaskCount(orderTasks(o, have, now)), upcoming,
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
      {!dim && (
        <div className="flex gap-2 border-t hairline p-3">
          <Link href={t.href} className={`${btnSecondary} flex-1 justify-center px-3 text-sm`}>Details</Link>
          {t.coords && (
            <Link href={`${t.href}#directions`} className={`${btnPrimary} flex-1 justify-center px-3 text-sm`} data-testid="trip-directions">
              <Navigation className="size-4" aria-hidden /> Directions
            </Link>
          )}
        </div>
      )}
    </li>
  );

  return (
    <PageShell title="My trips" intro={upcoming.length ? `${upcoming.length} upcoming · open a trip for the pickup map, directions and everything to bring.` : undefined}>
      {trips.length === 0 ? (
        <div className={`${cardCls} flex flex-col items-center p-10 text-center`}>
          <KeyArt className="h-28 w-44 text-gray-900" />
          <p className="mt-4 text-gray-600">You have no reservations yet.</p>
          <Link href="/#search" className={`${btnPrimary} mt-5`}>Search vehicles</Link>
        </div>
      ) : (
        <div className="space-y-10">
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
