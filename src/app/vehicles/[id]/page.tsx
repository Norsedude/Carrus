import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Building2, Cog, LayoutDashboard, MapPin, Palette, Pencil, ShieldCheck, Tag, UserRound, Users } from "lucide-react";
import { startBookingAction } from "@/app/actions/booking";
import { AvailabilityCalendar } from "@/components/availability-calendar";
import { TripPlanner } from "@/components/trip-planner";
import { RATES_AS_OF, nearestMetro } from "@/lib/regional-rates";
import { VehicleImage } from "@/components/brand";
import { CompareToggle } from "@/components/compare";
import { FuelBadge, FuelIcon, FuelTypeArt, fuelOf } from "@/components/fuel";
import { FUEL_LABELS } from "@/lib/fuel";
import { ShareButton } from "@/components/share-button";
import { getSessionUser } from "@/lib/auth/session";
import { CANCELLATION_TEXT, PriceBreakdownView } from "@/components/price";
import { Badge, Field, Notice, StateBadge, btnPrimary, btnSecondary, cardCls } from "@/components/ui";
import { vehicleName } from "@/components/vehicle-card";
import { getNow } from "@/lib/clock";
import { formatCents } from "@/lib/money";
import { createClient } from "@/lib/supabase/server";
import { MAX_RENTAL_DAYS, formatDateTime, timeOfDay, utcToZonedLocal } from "@/lib/time";
import { loadVehicleCalendar } from "@/server/vehicles/availability";
import { calendarWindow } from "@/server/vehicles/calendar";
import { ensureLocation } from "@/server/search/geocode";
import { distanceMiles, resolveLocation } from "@/server/search/location";
import { validateDates, type RawParams } from "@/server/search/validator";
import { availableVehicleIds, getVehicleRow, primaryPhoto, toListing } from "@/server/vehicles/repository";

export const metadata: Metadata = { title: "Vehicle details" };

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export default async function VehiclePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<RawParams> }) {
  const { id } = await params;
  const raw = await searchParams;
  const db = await createClient();
  const row = await getVehicleRow(db, id); // RLS: published + verified, or the owner/admin
  if (!row) notFound();
  // The partner who listed this car sees it as renters do, but manages it instead of booking it.
  const user = await getSessionUser();
  const isOwner = user ? (await db.from("partners").select("owner_user_id").eq("id", row.partner_id).maybeSingle()).data?.owner_user_id === user.id : false;

  const pickup = one(raw.pickup);
  const ret = one(raw.return);
  const locationText = one(raw.location);
  const origin = locationText ? ((await ensureLocation(locationText)) ?? resolveLocation(locationText)) : null;
  const hasDates = Boolean(pickup || ret);
  const dates = hasDates ? validateDates(pickup, ret, row.time_zone, getNow()) : null;
  const listing = dates?.ok ? toListing(row, dates.pickupAt, dates.returnAt) : null;
  const available = dates?.ok ? (await availableVehicleIds(db, dates.pickupAt, dates.returnAt)).includes(row.id) : null;
  const name = vehicleName(row);
  const isPublic = row.lifecycle_status === "published";
  const verified = row.partner.verification_status === "verified";
  const photo = primaryPhoto(row);
  const gallery = [...(row.photos ?? [])].sort((a, b) => Number(b.is_primary) - Number(a.is_primary) || a.position - b.position).map((p) => p.storage_path);
  const isRequest = row.booking_mode === "request";
  // The calendar starts at the trip's month, or a month the renter paged to (?cal=YYYY-MM, up to a year ahead).
  const calendar = calendarWindow({ timeZone: row.time_zone, now: getNow(), tripStart: dates?.ok ? dates.pickupAt : null, cal: one(raw.cal) });
  const fuel = fuelOf(row.fuel_type);
  const months = await loadVehicleCalendar(db, { vehicleId: row.id, timeZone: row.time_zone, from: calendar.from, now: getNow() });
  const tripDays = dates?.ok
    ? { from: utcToZonedLocal(dates.pickupAt, row.time_zone).slice(0, 10), to: utcToZonedLocal(new Date(dates.returnAt.getTime() - 1), row.time_zone).slice(0, 10) }
    : undefined;
  const self = `/vehicles/${row.id}?${new URLSearchParams({ pickup, return: ret, location: locationText }).toString()}`;
  const backToSearch = `/search?${new URLSearchParams({ location: locationText || row.location_label, pickup, return: ret }).toString()}`;
  const glance = [
    { icon: Users, label: `${row.seats} seats` },
    { icon: Tag, label: row.vehicle_type },
    { icon: Cog, label: row.transmission },
    { icon: null, label: FUEL_LABELS[fuel] },
    { icon: Palette, label: row.color || "Color not listed" },
  ];

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6">
      {dates?.ok && (
        <p className="mb-5">
          <Link href={backToSearch} className="group inline-flex items-center gap-2 text-[0.95rem] font-medium text-gray-700 hover:text-gray-900">
            <ArrowLeft className="size-4 transition-transform duration-500 group-hover:-translate-x-1" aria-hidden /> Back to search results
          </Link>
        </p>
      )}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h1 className="text-4xl text-gray-900 sm:text-5xl">
          {row.make} {row.model}
        </h1>
        {row.lifecycle_status === "published" && <ShareButton path={`/vehicles/${row.id}`} title={`${row.year} ${row.make} ${row.model} on Carrus`} />}
      </div>
      <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[0.95rem] text-gray-500">
        <span>{row.year}</span>
        <span className="inline-flex items-center gap-1.5">
          {row.partner.kind === "company" ? <Building2 className="size-4 text-accent" aria-hidden /> : <UserRound className="size-4 text-accent" aria-hidden />}
          {row.partner.display_name}
        </span>
        {verified && isPublic && <Badge tone="green">Verified listing</Badge>}
        <Badge tone="blue">Exact vehicle</Badge>
        <FuelBadge fuel={fuel} />
        {isRequest && <Badge tone="amber">Host approval required</Badge>}
        {!isPublic && <Badge tone="amber">Not public: {row.lifecycle_status.replace("_", " ")}</Badge>}
        <span>Listing {row.public_code}</span>
      </p>

      {one(raw.problem) === "error" && (
        <div className="mt-5">
          <Notice tone="error" title="We could not start this booking">
            Nothing was booked or charged. Try again in a moment; if it keeps happening, contact Carrus support.
          </Notice>
        </div>
      )}
      {one(raw.problem) === "unavailable" && (
        <div className="mt-5">
          <Notice tone="error" title="No longer available for these dates">
            Someone else reserved this vehicle, or its availability changed. Nothing was booked. Try other dates or another vehicle.
          </Notice>
        </div>
      )}

      <div className="mt-6 grid gap-8 lg:grid-cols-[1fr_24rem]">
        <div className="min-w-0 space-y-6">
          <div>
            <VehicleImage photoUrl={photo} name={name} type={row.vehicle_type} color={row.color} className="photo-luxe clip-reveal aspect-[16/10] w-full rounded-2xl" sizes="(min-width: 1024px) 50rem, 100vw" priority />
            {!photo && <p className="mt-2 text-sm text-gray-500">Illustration only. The host has not added photos of this vehicle yet.</p>}
            {gallery.length > 1 && (
              <ul className="mt-3 flex gap-3 overflow-x-auto pb-1" aria-label="More photos">
                {gallery.slice(1).map((url, i) => (
                  <li key={url} className="shrink-0">
                    <a href={url} target="_blank" rel="noopener noreferrer" className="block">
                      <VehicleImage photoUrl={url} name={`${name}, photo ${i + 2}`} type={row.vehicle_type} color={row.color} className="photo-luxe aspect-[4/3] w-36 rounded-xl" sizes="9rem" />
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <section aria-labelledby="glance-heading">
            <h2 id="glance-heading" className="text-2xl text-gray-900">At a glance</h2>
            <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
              {glance.map(({ icon: Icon, label }) => (
                <li key={label} className={`${cardCls} p-4`}>
                  {Icon ? <Icon className="size-5 text-accent" aria-hidden /> : <FuelIcon fuel={fuel} className="size-5 text-accent" />}
                  <p className="mt-2 font-semibold text-gray-900">{label}</p>
                </li>
              ))}
            </ul>
            {row.description && <p className="mt-4 leading-relaxed text-gray-600">{row.description}</p>}
          </section>

          <section className={`${cardCls} flex items-center gap-4 p-5`} aria-label="Host">
            <span aria-hidden className="flex size-12 shrink-0 items-center justify-center rounded-full bg-accent-soft font-display text-xl font-semibold text-accent">
              {row.partner.display_name[0]}
            </span>
            <div>
              <h2 className="text-xl text-gray-900">
                {row.partner.kind === "company" ? "Rented from" : "Hosted by"} {row.partner.display_name}
              </h2>
              <p className="text-[0.95rem] text-gray-500">
                {verified ? "Verified Rental Partner, reviewed by a Carrus administrator" : "Not yet verified"} ·{" "}
                {row.booking_mode === "instant" ? "Instant confirmation" : "Host approval required"}
              </p>
            </div>
          </section>

          {listing && (
            <section className={`${cardCls} p-6`}>
              <PriceBreakdownView price={listing.price} heading="Full price for your dates" />
            </section>
          )}

          <section id="calendar" className={`${cardCls} scroll-mt-24 p-6`} aria-labelledby="calendar-heading">
            <h2 id="calendar-heading" className="mb-4 text-2xl text-gray-900">Availability</h2>
            <AvailabilityCalendar
              months={months}
              selected={tripDays}
              picker={isOwner || !isPublic ? undefined : {
                path: `/vehicles/${row.id}`,
                keep: locationText ? { location: locationText } : {},
                pickupTime: timeOfDay(pickup),
                returnTime: timeOfDay(ret),
                prevMonth: calendar.prevMonth,
                nextMonth: calendar.nextMonth,
                earliest: calendar.earliest,
                maxDays: MAX_RENTAL_DAYS,
              }}
            />
          </section>

          {listing && (
            <section className={`${cardCls} p-6`} aria-labelledby="estimate-heading">
              <h2 id="estimate-heading" className="text-2xl text-gray-900">Estimate your trip</h2>
              <p className="mb-5 mt-1 text-sm text-gray-600">Add where you plan to drive to see miles, time and fuel cost on top of the rental.</p>
              <TripPlanner
                storageKey={`vehicle-${row.id}`}
                start={{ label: row.location_label, lat: row.latitude, lng: row.longitude }}
                vehicle={{ make: row.make, model: row.model, vehicleType: row.vehicle_type, transmission: row.transmission, fuelType: fuel }}
                days={listing.price.billableDays}
                rentalTotalCents={listing.price.totalCents}
                rates={(() => {
                  const m = nearestMetro({ lat: row.latitude, lng: row.longitude });
                  return { metro: m.name, gas: m.gas, homeKwh: m.homeKwh, fastKwh: m.fastKwh, asOf: RATES_AS_OF };
                })()}
              />
            </section>
          )}

          <section className={`${cardCls} p-6`} aria-labelledby="where-heading">
            <h2 id="where-heading" className="text-2xl text-gray-900">Pickup and return location</h2>
            <p className="mt-3 flex items-start gap-2 text-gray-900">
              <MapPin className="mt-1 size-4 shrink-0 text-gray-500" aria-hidden />
              <span>
                {row.location_label}
                {origin && ` · ${distanceMiles(origin.coordinates, { lat: row.latitude, lng: row.longitude }).toFixed(1)} mi (straight line) from ${origin.label}`}
              </span>
            </p>
            <p className="mt-2 text-sm text-gray-500">Listing last updated {formatDateTime(row.updated_at, row.time_zone)}.</p>
          </section>
        </div>

        <aside className={`${cardCls} h-fit space-y-5 p-6 lg:sticky lg:top-24`}>
          {isOwner ? (
            <div className="space-y-4" data-testid="owner-panel">
              <p className="font-display text-4xl font-semibold tabular-nums text-gray-900">{formatCents(row.daily_rate_cents)}/day</p>
              <div className="rounded-xl bg-accent-soft p-4 text-sm text-gray-700">
                <p className="flex items-center gap-2 font-medium text-gray-900">This is your listing <StateBadge state={row.lifecycle_status} /></p>
                <p className="mt-1">This is how renters see it. Booking is turned off for you because you are the host.</p>
              </div>
              <Link href={`/partner/vehicles/${row.id}/edit`} className={`${btnPrimary} w-full`}><Pencil className="size-4" aria-hidden /> Edit listing</Link>
              <Link href="/partner" className={`${btnSecondary} w-full`}><LayoutDashboard className="size-4" aria-hidden /> Partner dashboard</Link>
              {row.lifecycle_status === "published" && <ShareButton path={`/vehicles/${row.id}`} title={`${row.year} ${row.make} ${row.model} on Carrus`} className="w-full" />}
            </div>
          ) : (
          <>
          {listing ? (
            <div className="border-b border-gray-200 pb-5">
              <p className="font-display text-4xl font-semibold tabular-nums text-gray-900">
                <span data-testid="headline-total">{formatCents(listing.price.totalCents)}</span> total
              </p>
              <p className="mt-1 text-[0.95rem] text-gray-500">
                {formatCents(row.daily_rate_cents)}/day · {listing.price.billableDays} day{listing.price.billableDays === 1 ? "" : "s"} · taxes and fees included
              </p>
            </div>
          ) : (
            <div className="border-b border-gray-200 pb-5">
              <p className="font-display text-4xl font-semibold tabular-nums text-gray-900">{formatCents(row.daily_rate_cents)}/day</p>
              <p className="mt-1 text-[0.95rem] text-gray-500">Choose dates to see the full total.</p>
            </div>
          )}

          {/* Keyed by the dates so picking days on the calendar refreshes these fields. */}
          <form key={`${pickup}|${ret}`} action={`/vehicles/${row.id}`} method="get" noValidate className="space-y-3">
            <h2 className="text-xl text-gray-900">Your trip</h2>
            <p className="text-sm text-gray-600">Enter dates here, or <a href="#calendar" className="font-medium text-gray-900 underline underline-offset-4">pick them on the calendar</a>.</p>
            <input type="hidden" name="location" value={locationText} />
            <Field label="Pickup date and time" name="pickup" type="datetime-local" required defaultValue={pickup} error={dates && !dates.ok ? dates.fieldErrors.pickup : undefined} />
            <Field label="Return date and time" name="return" type="datetime-local" required defaultValue={ret} error={dates && !dates.ok ? dates.fieldErrors.return : undefined} />
            <button type="submit" className={`${btnSecondary} w-full`}>{listing ? "Update dates" : "Check price and availability"}</button>
          </form>

          {listing && dates?.ok && (
            <div className="space-y-3 border-t border-gray-200 pt-5">
              <FuelTypeArt fuel={fuel} />
              {available ? (
                isPublic ? (
                  <form action={startBookingAction} className="space-y-3">
                    <input type="hidden" name="vehicleId" value={row.id} />
                    <input type="hidden" name="pickup" value={pickup} />
                    <input type="hidden" name="return" value={ret} />
                    <input type="hidden" name="location" value={locationText} />
                    <input type="hidden" name="back" value={self} />
                    <button type="submit" className={`${btnPrimary} w-full py-3 text-base`}>{isRequest ? "Request to book" : "Reserve this vehicle"}</button>
                    <p className="flex items-center gap-2 text-[0.95rem] text-emerald-700" data-testid="availability">
                      <ShieldCheck className="size-4" aria-hidden /> Available for these dates · {CANCELLATION_TEXT[row.cancellation_policy] ?? ""}
                    </p>
                    <p className="text-sm text-gray-500">
                      {isRequest ? "The host approves each booking within 24 hours. Nothing is booked or charged yet." : "Next you review the details. Nothing is booked or charged yet."}
                    </p>
                  </form>
                ) : (
                  <Notice tone="warning">This listing is not public, so it cannot be reserved.</Notice>
                )
              ) : (
                <Notice tone="warning" title="Not available for these dates">
                  <span data-testid="availability">Choose different dates, or go back to the results for other vehicles.</span>
                </Notice>
              )}
              {isPublic && <CompareToggle id={row.id} name={`${row.make} ${row.model}`} pickup={pickup} ret={ret} location={locationText} summary />}
            </div>
          )}
          </>
          )}
        </aside>
      </div>
    </main>
  );
}
