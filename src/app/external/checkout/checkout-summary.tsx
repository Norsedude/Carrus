import { CalendarDays, MapPin, ShieldCheck } from "lucide-react";
import { VehicleImage } from "@/components/brand";
import { FuelTypeArt, fuelOf } from "@/components/fuel";
import { PhotoCredit } from "@/components/photo-credit";
import { cardCls } from "@/components/ui";
import { formatCents } from "@/lib/money";
import { formatDateTime } from "@/lib/time";
import type { VehicleListing } from "@/server/search/types";

const lineLabel = (label: string) => label.replace(/\bdemo\s+/gi, "").replace(/^./, (c) => c.toUpperCase());

/** Order summary beside an external-source checkout. */
export function CheckoutSummary({ listing, pickupAt, returnAt, ownFleet, sourceUrl }: { listing: VehicleListing; pickupAt: string | Date; returnAt: string | Date; ownFleet: boolean; sourceUrl?: string }) {
  const days = listing.price.billableDays;
  return (
    <aside className={`${cardCls} h-fit overflow-hidden lg:sticky lg:top-24`} data-testid="checkout-summary">
      <VehicleImage photoUrl={listing.photoUrl} name={`${listing.make} ${listing.model}`} type={listing.vehicleType} color={listing.color} className="photo-luxe aspect-[16/10] w-full rounded-none" sizes="380px" />
      <div className="space-y-4 p-5">
        <div>
          <h2 className="text-xl">{listing.year} {listing.make} {listing.model}</h2>
          <p className="text-sm text-gray-600">{listing.exactMatch ? "Exact vehicle" : "Or similar"} · {listing.seats} seats · {listing.transmission}</p>
          <PhotoCredit credit={listing.photoCredit} className="mt-1 break-words" />
        </div>
        <ul className="space-y-2 text-sm text-gray-700">
          <li className="flex gap-2"><CalendarDays className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden /><span>{formatDateTime(pickupAt, listing.timeZone)}<span className="block text-gray-500">to {formatDateTime(returnAt, listing.timeZone)} · {days} day{days === 1 ? "" : "s"}</span></span></li>
          <li className="flex gap-2"><MapPin className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden /><span>{listing.locationLabel}<span className="block text-gray-500">Pickup and return</span></span></li>
          {ownFleet && <li className="flex gap-2"><ShieldCheck className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden />Rented from Carrus Fleet · free cancellation until 24 hours before pickup</li>}
        </ul>
        <FuelTypeArt fuel={fuelOf(listing.fuelType)} />
        <dl className="space-y-1.5 border-t hairline pt-3 text-sm">
          {listing.price.lines.map((line) => (
            <div key={line.code} className="flex justify-between gap-3 text-gray-700"><dt>{lineLabel(line.label)}</dt><dd className="tabular-nums">{formatCents(line.cents)}</dd></div>
          ))}
          <div className="flex justify-between gap-3 border-t hairline pt-2 text-base font-semibold text-gray-900"><dt>Total</dt><dd className="tabular-nums">{formatCents(listing.price.totalCents)}</dd></div>
          {listing.price.depositCents > 0 && <div className="flex justify-between gap-3 text-gray-700"><dt>Deposit</dt><dd className="tabular-nums">{formatCents(listing.price.depositCents)}</dd></div>}
        </dl>
        {!ownFleet && (
          <div className="space-y-1 text-xs text-gray-500">
            <p><strong>Cancellation:</strong> {listing.cancellationPolicy}</p>
            {sourceUrl && <p><a href={sourceUrl} target="_blank" rel="noopener noreferrer" className="underline">Original listing</a>{listing.termsUrl && <> · <a href={listing.termsUrl} target="_blank" rel="noopener noreferrer" className="underline">Provider terms</a></>}</p>}
          </div>
        )}
      </div>
    </aside>
  );
}
