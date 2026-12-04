import Link from "next/link";
import { ArrowUpRight, BadgeCheck, Building2, MapPin } from "lucide-react";
import { VehicleImage } from "@/components/brand";
import { CompareToggle } from "@/components/compare";
import { FuelBadge } from "@/components/fuel";
import { PhotoCredit } from "@/components/photo-credit";
import { Badge, btnPrimary, cardCls } from "@/components/ui";
import { formatCents } from "@/lib/money";
import { DEFAULT_RADIUS_MILES, radiusParam } from "@/lib/radius";
import type { VehicleListing } from "@/server/search/types";

export function vehicleName(l: { year: number; make: string; model: string }): string {
  return `${l.year} ${l.make} ${l.model}`;
}

export function vehicleHref(id: string, trip: { pickup: string; ret: string; location: string }): string {
  const params = new URLSearchParams({ pickup: trip.pickup, return: trip.ret, location: trip.location });
  return `/vehicles/${id}?${params.toString()}`;
}

/** Checkout for a listing Carrus does not hold itself (Carrus Fleet, demo and partner-feed offers). */
export function externalCheckoutHref(
  l: Pick<VehicleListing, "providerKey" | "providerListingId">,
  trip: { pickup: string; ret: string; location: string; radius?: number },
): string {
  const params = new URLSearchParams({
    providerKey: l.providerKey,
    listingId: l.providerListingId,
    location: trip.location,
    pickup: trip.pickup,
    return: trip.ret,
    radius: radiusParam(trip.radius ?? DEFAULT_RADIUS_MILES),
  });
  return `/external/checkout/new?${params.toString()}`;
}

/**
 * Where "Reserve" (and a click anywhere on a result) goes: a Carrus car's page,
 * where the renter picks dates and books, or straight to checkout for other
 * sources. Null when the result cannot be booked through Carrus.
 */
export function reserveHref(
  l: Pick<VehicleListing, "id" | "bookingCapability" | "sourceUrl" | "providerKey" | "providerListingId">,
  trip: { pickup: string; ret: string; location: string; radius?: number },
): string | null {
  if (l.bookingCapability === "native_booking") return vehicleHref(l.id, trip);
  return l.sourceUrl ? externalCheckoutHref(l, trip) : null;
}

const wholeDollars = (cents: number) => (cents % 100 === 0 ? `$${cents / 100}` : formatCents(cents));

/** Carrus-managed listings (no outside company involved). */
export const OWN_FLEET = ["public-demo", "demo-external"];

/** Who lists the car: the host or rental company, Carrus Fleet, or the outside provider. */
export function listedBy(l: Pick<VehicleListing, "partner" | "providerKey" | "providerName">): { name: string; kind: string; verified: boolean } {
  if (l.partner) return { name: l.partner.displayName, kind: l.partner.kind === "company" ? "Rental company" : "Individual host", verified: l.partner.verified };
  if (OWN_FLEET.includes(l.providerKey)) return { name: "Carrus Fleet", kind: "Carrus-managed fleet", verified: true };
  return { name: l.providerName, kind: "Rental company", verified: false };
}

/**
 * Search result row: photo, the exact vehicle, who offers it, and the all-in
 * total. The whole card is one link (the "Reserve" button stretched over it),
 * so the photo, the name and the button all go to the same place. Controls on
 * top of it (compare, price breakdown, photo credit) sit above the overlay.
 */
export function VehicleCard({ listing, trip }: { listing: VehicleListing; trip: { pickup: string; ret: string; location: string; radius?: number } }) {
  const name = vehicleName(listing);
  const native = listing.bookingCapability === "native_booking";
  const days = listing.price.billableDays;
  const specs = [listing.year, `${listing.seats} seats`, listing.transmission, listing.vehicleType].join(" · ");
  const owner = listedBy(listing);
  const ownFleet = OWN_FLEET.includes(listing.providerKey);
  const href = reserveHref(listing, trip);
  // A pressed button must not shrink (scale) while stretched, or the click would miss the card.
  const reserveCls = `${btnPrimary.replace("active:scale-[0.98] ", "")} after:absolute after:inset-0 after:z-0 after:rounded-2xl after:content-['']`;
  const above = "relative z-10";
  return (
    <li className="@container" data-testid="vehicle-card" data-code={listing.publicCode} data-fuel={listing.fuelType}>
      <div className={`${cardCls} lift group relative grid h-full grid-cols-1 gap-5 p-4 @xl:grid-cols-[13rem_minmax(0,1fr)] @xl:p-5 @4xl:grid-cols-[15rem_minmax(0,1fr)_12rem] ${href ? "cursor-pointer" : ""}`}>
      <div className="w-full @xl:row-span-2 @4xl:row-span-1">
        <div className="relative">
          <VehicleImage
            photoUrl={listing.photoUrl}
            name={name}
            type={listing.vehicleType}
            color={listing.color}
            className="photo-luxe aspect-[3/2] w-full rounded-xl"
            sizes="(min-width: 768px) 16rem, 100vw"
          />
          {/* Every result can be compared: Carrus cars, demo listings and partner offers. */}
          <div className="absolute left-2.5 top-2.5 z-10">
            <CompareToggle
              variant="overlay"
              id={listing.id}
              name={`${listing.make} ${listing.model}`}
              pickup={trip.pickup}
              ret={trip.ret}
              location={trip.location}
              snapshot={{
                name: `${listing.make} ${listing.model}`,
                photoUrl: listing.photoUrl,
                year: listing.year,
                type: listing.vehicleType,
                seats: listing.seats,
                transmission: listing.transmission,
                exact: listing.exactMatch,
                demo: listing.isMockSource && !ownFleet,
                offeredBy: owner.name,
                distanceMiles: listing.distanceMiles,
                dailyCents: listing.dailyRateCents,
                totalCents: listing.price.totalCents,
                days: listing.price.billableDays,
                lines: listing.price.lines,
                href: href ?? "#",
                external: false,
              }}
            />
          </div>
        </div>
        <PhotoCredit credit={listing.photoCredit} className={`${above} mt-1.5`} />
      </div>

      <div className="min-w-0 flex-1 space-y-2">
        <h3 className="text-[1.6rem] text-gray-900 underline-offset-4 group-hover:underline" data-testid="card-name">
          {listing.make} {listing.model}
        </h3>
        <p className="text-[0.95rem] text-gray-600">{specs}</p>
        <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[0.9rem] text-gray-500">
          <span className="inline-flex items-center gap-1.5">
            <MapPin className="size-4" aria-hidden />
            {listing.distanceMiles !== null ? `${listing.distanceMiles.toFixed(1)} mi away` : listing.locationLabel}
          </span>
        </p>
        <p className="flex flex-wrap items-center gap-1.5 text-[0.9rem] text-gray-700" data-testid="listed-by">
          {owner.verified ? <BadgeCheck className="size-4 shrink-0 text-accent" aria-hidden /> : <Building2 className="size-4 shrink-0 text-gray-500" aria-hidden />}
          <span>Listed by <span className="font-medium text-gray-900">{owner.name}</span></span>
          <span className="text-gray-500">· {owner.kind}{owner.verified ? ", verified" : ""}</span>
        </p>
        <p className="flex flex-wrap gap-1.5 pt-1">
          <FuelBadge fuel={listing.fuelType} />
          {(listing.cancellationPolicy === "free_24h" || ownFleet) && <Badge tone="green">Free cancellation</Badge>}
          {listing.exactMatch ? <Badge tone="blue">Exact vehicle</Badge> : <Badge tone="amber">Or similar</Badge>}
          {listing.bookingMode === "request" && <Badge tone="neutral">Host approval</Badge>}
          {listing.isMockSource && !ownFleet && <Badge tone="amber">Demo</Badge>}
        </p>
        {!native && listing.sourceUrl && (
          <details className={`${above} w-fit max-w-full cursor-auto pt-1 text-sm text-gray-700`}>
            <summary className="inline-flex cursor-pointer list-none items-center gap-1 text-sm font-medium text-gray-900 underline decoration-gray-300 underline-offset-4 hover:decoration-gray-900 [&::-webkit-details-marker]:hidden">
              Price breakdown
            </summary>
            <div className="mt-3 space-y-2 rounded-xl bg-gray-50 p-4">
              <dl className="space-y-1">
                {listing.price.lines.map((line) => (
                  <div key={line.code} className="flex justify-between gap-4"><dt>{line.label}</dt><dd className="tabular-nums">{formatCents(line.cents)}</dd></div>
                ))}
                <div className="flex justify-between gap-4 border-t hairline pt-1 font-semibold text-gray-900"><dt>Total</dt><dd className="tabular-nums">{formatCents(listing.price.totalCents)}</dd></div>
                {listing.price.depositCents > 0 && <div className="flex justify-between gap-4"><dt>Deposit</dt><dd>{formatCents(listing.price.depositCents)}</dd></div>}
              </dl>
              <p className="text-xs text-gray-500">{listing.cancellationPolicy}</p>
              {!ownFleet && listing.termsUrl && <a href={listing.termsUrl} target="_blank" rel="noopener noreferrer" className="text-xs font-medium text-gray-900 underline underline-offset-4">Terms</a>}
            </div>
          </details>
        )}
      </div>

      <div className="flex flex-col gap-1 border-t hairline pt-4 @xl:col-start-2 @xl:flex-row @xl:flex-wrap @xl:items-center @xl:gap-x-4 @4xl:col-start-3 @4xl:row-start-1 @4xl:flex-col @4xl:items-end @4xl:gap-x-0 @4xl:border-l @4xl:border-t-0 @4xl:pl-5 @4xl:pt-0 @4xl:text-right">
        <p className="text-sm text-gray-500">{wholeDollars(listing.dailyRateCents)}/day</p>
        <p className="font-display text-[1.65rem] font-semibold tabular-nums tracking-[-0.02em] text-gray-900">
          <span className="sr-only">Estimated total </span>
          <span data-testid="card-total">{formatCents(listing.price.totalCents)}</span>
        </p>
        <p className="text-sm text-gray-500">
          {listing.price.complete ? `${days} day${days === 1 ? "" : "s"} · all-in` : "Estimate"}
        </p>
        {href ? (
          // A plain anchor for checkout links: following one starts an order, so it must not be prefetched.
          native ? (
            <Link href={href} className={`${reserveCls} mt-3 w-full whitespace-nowrap @xl:ml-auto @xl:mt-0 @xl:w-auto @4xl:ml-0 @4xl:mt-3`} data-testid="reserve">
              Reserve<span className="sr-only">: {name}</span>
            </Link>
          ) : (
            <a href={href} className={`${reserveCls} mt-3 w-full whitespace-nowrap @xl:ml-auto @xl:mt-0 @xl:w-auto @4xl:ml-0 @4xl:mt-3`} data-testid="reserve">
              Reserve<span className="sr-only">: {name}</span>
            </a>
          )
        ) : (
          <p className="mt-2 text-xs text-gray-500">Not bookable on Carrus.</p>
        )}
      </div>
      </div>
    </li>
  );
}

/** Compact card for the home page: photo, name, daily rate. */
export function FeaturedCard({ listing, trip }: { listing: VehicleListing; trip: { pickup: string; ret: string; location: string } }) {
  const name = vehicleName(listing);
  return (
    <div className="lift group relative rounded-2xl">
      <VehicleImage photoUrl={listing.photoUrl} name={name} type={listing.vehicleType} color={listing.color} className="photo-luxe aspect-[4/3] w-full rounded-2xl" />
      <div className="px-1 pb-1 pt-4">
        <h3 className="text-[1.45rem] text-gray-900">
          <Link href={vehicleHref(listing.id, trip)} className="after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:rounded-xl focus-visible:after:outline-2 focus-visible:after:outline-brand">
            {listing.make} {listing.model}
          </Link>
        </h3>
        <p className="mt-1 text-sm text-gray-500">
          {listing.year} · {listing.vehicleType} · {listing.seats} seats
        </p>
        <p className="mt-3 flex items-baseline justify-between border-t hairline pt-3">
          <span className="font-display text-xl font-semibold text-gray-900">{wholeDollars(listing.dailyRateCents)}<span className="font-sans text-sm font-normal text-gray-500">/day</span></span>
          <ArrowUpRight className="size-5 text-gray-400 transition-all duration-500 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-gray-900" aria-hidden />
        </p>
      </div>
    </div>
  );
}
