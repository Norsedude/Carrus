import { CalendarDays } from "lucide-react";
import { AvailabilityCalendar } from "@/components/availability-calendar";
import { cardCls } from "@/components/ui";
import { getNow } from "@/lib/clock";
import { MAX_RENTAL_DAYS, formatDateTime, timeOfDay, utcToZonedLocal } from "@/lib/time";
import { KNOWN_LOCATIONS, distanceMiles, type Coordinates } from "@/server/search/location";
import { calendarWindow, openCalendar } from "@/server/vehicles/calendar";

/** The known place nearest a search point, for re-pricing an order whose search text was not kept. */
export function nearestPlaceLabel(point: Coordinates): string {
  let best = KNOWN_LOCATIONS[0];
  for (const place of KNOWN_LOCATIONS) {
    if (distanceMiles(point, place.coordinates) < distanceMiles(point, best.coordinates)) best = place;
  }
  return best.label;
}

/**
 * Trip dates on an external-source checkout (Carrus Fleet and other sources
 * without their own inventory, so every future day is open). Picking a pickup
 * and return day reloads checkout at /external/checkout/new with the new dates,
 * which re-prices the offer (and, when signed in, starts a fresh order).
 */
export function CheckoutDates({
  offer,
  pickupAt,
  returnAt,
  timeZone,
  cal,
  monthPath,
}: {
  /** Re-quoting details: which listing, and the search it came from. */
  offer: { providerKey: string; listingId: string; location: string; radius: string };
  pickupAt: Date;
  returnAt: Date;
  timeZone: string;
  /** Month the renter paged to (YYYY-MM). */
  cal?: string;
  /** Page to stay on while paging months (an order page); defaults to reloading checkout with the same dates. */
  monthPath?: string;
}) {
  const now = getNow();
  const pickupLocal = utcToZonedLocal(pickupAt, timeZone);
  const returnLocal = utcToZonedLocal(returnAt, timeZone);
  const window = calendarWindow({ timeZone, now, tripStart: pickupAt, cal });
  const months = openCalendar({ from: window.from, timeZone, now });
  const keep = { providerKey: offer.providerKey, listingId: offer.listingId, location: offer.location, radius: offer.radius };
  return (
    <section id="dates" className={`${cardCls} scroll-mt-24 p-5 sm:p-6`} aria-labelledby="dates-heading" data-testid="checkout-dates">
      <h2 id="dates-heading" className="flex items-center gap-2 text-xl text-gray-900">
        <CalendarDays className="size-5 text-accent" aria-hidden /> Trip dates
      </h2>
      <p className="mt-1 text-sm text-gray-600">
        {formatDateTime(pickupAt, timeZone)} to {formatDateTime(returnAt, timeZone)}. Change them below; the price updates for the new dates.
      </p>
      <div className="mt-4">
        <AvailabilityCalendar
          alwaysOpen
          months={months}
          selected={{ from: pickupLocal.slice(0, 10), to: utcToZonedLocal(new Date(returnAt.getTime() - 1), timeZone).slice(0, 10) }}
          picker={{
            path: "/external/checkout/new",
            keep,
            pickupTime: timeOfDay(pickupLocal),
            returnTime: timeOfDay(returnLocal),
            prevMonth: window.prevMonth,
            nextMonth: window.nextMonth,
            earliest: window.earliest,
            maxDays: MAX_RENTAL_DAYS,
            ...(monthPath ? { monthPath, monthKeep: { location: offer.location, radius: offer.radius } } : {}),
          }}
        />
      </div>
    </section>
  );
}
