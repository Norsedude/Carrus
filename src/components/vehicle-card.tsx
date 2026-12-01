import type { ReactNode } from "react";
import Link from "next/link";
import { startExternalDemoAction } from "@/app/actions/external-demo";
import { ArrowUpRight, BadgeCheck, Building2, MapPin } from "lucide-react";
import { VehicleImage } from "@/components/brand";
import { CompareToggle } from "@/components/compare";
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

const wholeDollars = (cents: number) => (cents % 100 === 0 ? `$${cents / 100}` : formatCents(cents));

/** Carrus-managed listings (no outside company involved). */
const OWN_FLEET = ["public-demo", "demo-external"];

/** Who lists the car: the host or rental company, Carrus Fleet, or the outside provider. */
export function listedBy(l: Pick<VehicleListing, "partner" | "providerKey" | "providerName">): { name: string; kind: string; verified: boolean } {
  if (l.partner) return { name: l.partner.displayName, kind: l.partner.kind === "company" ? "Rental company" : "Individual host", verified: l.partner.verified };
  if (OWN_FLEET.includes(l.providerKey)) return { name: "Carrus Fleet", kind: "Carrus-managed fleet", verified: true };
  return { name: l.providerName, kind: "Rental company", verified: false };
}

/** A link to a result's details, or plain content when there is nowhere to go. */
function CardLink({ href, external, hidden, className, children }: { href: string | null | undefined; external?: boolean; hidden?: boolean; className?: string; children: ReactNode }) {
  if (!href) return <>{children}</>;
  // The photo repeats the name link, so it is skipped by keyboard and screen readers.
  const a11y = hidden ? { tabIndex: -1, "aria-hidden": true } : {};
  return external ? (
    <a href={href} target="_blank" rel="noopener noreferrer" className={className} {...a11y}>{children}</a>
  ) : (
    <Link href={href} className={className} {...a11y}>{children}</Link>
  );
}

/** Search result row: photo, the exact vehicle, who offers it, and the all-in total. */
export function VehicleCard({ listing, trip }: { listing: VehicleListing; trip: { pickup: string; ret: string; location: string; radius?: number } }) {
  const name = vehicleName(listing);
  const native = listing.bookingCapability === "native_booking";
  const days = listing.price.billableDays;
  const specs = [listing.year, `${listing.seats} seats`, listing.transmission, listing.vehicleType].join(" · ");
  const owner = listedBy(listing);
  const ownFleet = OWN_FLEET.includes(listing.providerKey);
  // Photo and name open the listing: ours on Carrus, others on their own page.
  const detailHref = native ? vehicleHref(listing.id, trip) : listing.sourceUrl;
  return (
    <li className="@container" data-testid="vehicle-card" data-code={listing.publicCode}>
      <div className={`${cardCls} lift group grid h-full grid-cols-1 gap-5 p-4 @xl:grid-cols-[13rem_minmax(0,1fr)] @xl:p-5 @4xl:grid-cols-[15rem_minmax(0,1fr)_12rem]`}>
      <div className="relative w-full @xl:row-span-2 @4xl:row-span-1">
        <CardLink href={detailHref} external={!native} hidden className="block rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">
          <VehicleImage
            photoUrl={listing.photoUrl}
            name={name}
            type={listing.vehicleType}
            color={listing.color}
            className="photo-luxe aspect-[3/2] w-full rounded-xl"
            sizes="(min-width: 768px) 16rem, 100vw"
          />
        </CardLink>
        {/* Every result can be compared: Carrus cars, demo listings and partner offers. */}
        <div className="absolute left-2.5 top-2.5">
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
              demo: listing.isMockSource,
              offeredBy: owner.name,
              distanceMiles: listing.distanceMiles,
              dailyCents: listing.dailyRateCents,
              totalCents: listing.price.totalCents,
              days: listing.price.billableDays,
              lines: listing.price.lines,
              href: native ? vehicleHref(listing.id, trip) : (listing.sourceUrl ?? "#"),
              external: !native,
            }}
          />
        </div>
        <PhotoCredit credit={listing.photoCredit} className="mt-1.5" />
      </div>

      <div className="min-w-0 flex-1 space-y-2">
        <h3 className="text-[1.6rem] text-gray-900">
          <CardLink href={detailHref} external={!native} className="underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">
            {listing.make} {listing.model}
          </CardLink>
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
          {(listing.cancellationPolicy === "free_24h" || ownFleet) && <Badge tone="green">Free cancellation</Badge>}
          {listing.exactMatch ? <Badge tone="blue">Exact vehicle</Badge> : <Badge tone="amber">Or similar</Badge>}
          {listing.bookingMode === "request" && <Badge tone="neutral">Host approval</Badge>}
          {listing.isMockSource && !ownFleet && <Badge tone="amber">Demo</Badge>}
        </p>
        {!native && listing.sourceUrl && (
          <details className="pt-1 text-sm text-gray-700">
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
              {listing.termsUrl && <a href={listing.termsUrl} target="_blank" rel="noopener noreferrer" className="text-xs font-medium text-gray-900 underline underline-offset-4">Terms</a>}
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
        {native ? (
          <Link href={vehicleHref(listing.id, trip)} className={`${btnPrimary} mt-3 w-full @xl:ml-auto @xl:mt-0 @xl:w-auto @4xl:ml-0 @4xl:mt-3`}>
            View details<span className="sr-only">: {name}</span>
          </Link>
        ) : listing.sourceUrl ? (
          <>
            <form action={startExternalDemoAction} className="mt-3 w-full @xl:ml-auto @xl:mt-0 @xl:w-auto @4xl:ml-0 @4xl:mt-3">
              <input type="hidden" name="providerKey" value={listing.providerKey} />
              <input type="hidden" name="listingId" value={listing.providerListingId} />
              <input type="hidden" name="location" value={trip.location} />
              <input type="hidden" name="pickup" value={trip.pickup} />
              <input type="hidden" name="return" value={trip.ret} />
              <input type="hidden" name="radius" value={radiusParam(trip.radius ?? DEFAULT_RADIUS_MILES)} />
              <button type="submit" className={`${btnPrimary} w-full whitespace-nowrap @xl:w-auto`}>{ownFleet ? "Reserve" : "Demo checkout"}<span className="sr-only">: {name}</span></button>
            </form>
            <a href={listing.sourceUrl} target="_blank" rel="noopener noreferrer" className="mt-1 text-sm text-gray-600 underline underline-offset-4 hover:text-gray-900">
              {ownFleet ? "About this car" : listing.isMockSource ? "About this listing" : "Original listing"}<span className="sr-only">: {name}</span>
            </a>
          </>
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
