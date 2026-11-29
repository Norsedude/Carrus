import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight, CalendarDays, MapPin } from "lucide-react";
import { VehicleImage } from "@/components/brand";
import { KeyArt } from "@/components/illustrations";
import { TripsMap } from "@/components/trips-map";
import { PageShell, StateBadge, btnPrimary, cardCls } from "@/components/ui";
import { requireUser } from "@/lib/auth/session";
import { getNow } from "@/lib/clock";
import { formatCents } from "@/lib/money";
import { createAdminClient, createClient } from "@/lib/supabase/server";
import { formatDateTime } from "@/lib/time";
import { expirePendingRequests } from "@/server/booking/requests";
import type { VehicleSnapshot } from "@/server/booking/service";
import type { VehicleListing } from "@/server/search/types";

export const metadata: Metadata = { title: "My trips" };

const DONE = ["cancelled", "declined", "expired", "completed", "payment_failed"];

function countdown(pickupAt: string, now: number): string {
  const ms = new Date(pickupAt).getTime() - now;
  if (ms <= 0) return "Under way";
  const days = Math.floor(ms / 86_400_000);
  if (days >= 1) return `In ${days} day${days === 1 ? "" : "s"}`;
  const hours = Math.max(1, Math.round(ms / 3_600_000));
  return `In ${hours} hour${hours === 1 ? "" : "s"}`;
}

export default async function TripsPage() {
  const user = await requireUser("/trips");
  await expirePendingRequests();
  const db = await createClient();
  const [{ data }, { data: demoData }] = await Promise.all([
    db.from("bookings").select("id, reference, state, pickup_at, return_at, total_cents, vehicle_snapshot, vehicle_id").eq("customer_id", user.id).order("pickup_at", { ascending: true }),
    db.from("external_demo_orders").select("id, state, demo_reference, pickup_at, return_at, total_cents, listing_snapshot, provider_name").eq("customer_id", user.id).eq("state", "confirmed").order("pickup_at", { ascending: true }),
  ]);
  const bookings = data ?? [];
  const demos = demoData ?? [];
  const now = getNow().getTime();
  const upcoming = bookings.filter((b) => new Date(b.return_at).getTime() >= now && !DONE.includes(b.state));
  const past = bookings.filter((b) => !upcoming.includes(b));

  // Pickup coordinates for the map (only this customer's own trips).
  const ids = [...new Set(upcoming.map((b) => b.vehicle_id))];
  const { data: cars } = ids.length ? await createAdminClient().from("vehicles").select("id, latitude, longitude").in("id", ids) : { data: [] };
  const coords = new Map((cars ?? []).map((c) => [c.id, { lat: c.latitude, lng: c.longitude }]));
  const points = [
    ...upcoming.flatMap((b) => {
      const c = coords.get(b.vehicle_id);
      const v = b.vehicle_snapshot as unknown as VehicleSnapshot;
      return c ? [{ ...c, label: `${v.make} ${v.model} · ${v.locationLabel}`, kind: "pickup" as const }] : [];
    }),
    ...demos
      .filter((d) => new Date(d.return_at).getTime() >= now)
      .map((d) => {
        const l = d.listing_snapshot as unknown as VehicleListing;
        return { ...l.coordinates, label: `${l.make} ${l.model} (demo)`, kind: "stop" as const };
      }),
  ];

  const card = (b: (typeof bookings)[number], dim = false) => {
    const v = b.vehicle_snapshot as unknown as VehicleSnapshot;
    return (
      <li key={b.id} data-testid="trip-row" data-reference={b.reference}>
        <Link href={`/trips/${b.id}`} className={`${cardCls} lift group flex h-full flex-col overflow-hidden ${dim ? "opacity-80" : ""}`}>
          <VehicleImage photoUrl={v.photoUrl} name={`${v.make} ${v.model}`} type={v.vehicleType} color={v.color} className="photo-luxe aspect-[16/9] w-full rounded-none" sizes="(min-width: 1024px) 24rem, 100vw" />
          <div className="flex flex-1 flex-col gap-2 p-4">
            <div className="flex items-start justify-between gap-2">
              <p className="text-lg font-semibold text-gray-900">{v.year} {v.make} {v.model}</p>
              <ArrowUpRight className="size-4 shrink-0 text-gray-400 transition-all duration-500 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-gray-900" aria-hidden />
            </div>
            <p className="flex flex-wrap items-center gap-2"><StateBadge state={b.state} />{!dim && <span className="text-xs font-medium text-accent">{countdown(b.pickup_at, now)}</span>}</p>
            <p className="flex items-center gap-1.5 text-sm text-gray-600"><CalendarDays className="size-4" aria-hidden />{formatDateTime(b.pickup_at, v.timeZone)}</p>
            <p className="flex items-center gap-1.5 text-sm text-gray-600"><MapPin className="size-4" aria-hidden /><span className="truncate">{v.locationLabel}</span></p>
            <p className="mt-auto flex items-baseline justify-between border-t hairline pt-3 text-sm text-gray-500">
              {b.reference}
              <span className="font-display text-lg font-semibold tabular-nums text-gray-900">{formatCents(b.total_cents)}</span>
            </p>
          </div>
        </Link>
      </li>
    );
  };

  return (
    <PageShell title="My trips" intro={upcoming.length ? `${upcoming.length} upcoming · plan stops and fuel costs on each trip.` : undefined}>
      {bookings.length === 0 && demos.length === 0 ? (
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
            {upcoming.length ? <ul className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">{upcoming.map((b) => card(b))}</ul> : <p className="text-sm text-gray-600">Nothing upcoming.</p>}
          </section>
          {past.length > 0 && (
            <section aria-labelledby="past-heading">
              <h2 id="past-heading" className="mb-4 text-2xl">Past and cancelled</h2>
              <ul className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">{past.map((b) => card(b, true))}</ul>
            </section>
          )}
          {demos.length > 0 && (
            <section aria-labelledby="demo-heading">
              <h2 id="demo-heading" className="mb-1 text-2xl">External demo checkouts</h2>
              <p className="mb-4 text-sm text-gray-600">Carrus simulations. No provider car was reserved and no payment was made.</p>
              <ul className="space-y-3">
                {demos.map((demo) => {
                  const listing = demo.listing_snapshot as unknown as VehicleListing;
                  return (
                    <li key={demo.id} className={`${cardCls} flex flex-wrap items-center justify-between gap-3 p-4`}>
                      <div>
                        <Link href={`/external/confirmation/${demo.id}`} className="font-semibold text-gray-900 underline-offset-4 hover:underline">{listing.year} {listing.make} {listing.model}</Link>
                        <p className="text-sm text-gray-600">{demo.provider_name} · {formatDateTime(demo.pickup_at, listing.timeZone)} · {demo.demo_reference}</p>
                      </div>
                      <span className="font-semibold tabular-nums">{formatCents(demo.total_cents)} demo total</span>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}
        </div>
      )}
    </PageShell>
  );
}
