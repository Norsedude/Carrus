import { CalendarDays } from "lucide-react";
import { AvailabilityCalendar } from "@/components/availability-calendar";
import { cardCls } from "@/components/ui";
import { getNow } from "@/lib/clock";
import { createClient } from "@/lib/supabase/server";
import { MAX_RENTAL_DAYS, formatDateTime, timeOfDay, utcToZonedLocal } from "@/lib/time";
import { loadVehicleCalendar } from "@/server/vehicles/availability";
import { calendarWindow } from "@/server/vehicles/calendar";

/**
 * Trip dates on the review and checkout pages for a Carrus car, with the car's
 * real availability. Picking new days prices a fresh quote through
 * /booking/new and returns to the same step; month arrows stay on this page.
 */
export async function BookingDates({
  vehicle,
  pickupAt,
  returnAt,
  step,
  path,
  cal,
}: {
  vehicle: { vehicleId: string; timeZone: string; locationLabel: string };
  pickupAt: Date;
  returnAt: Date;
  /** Which page the renter is on, and so where new dates continue. */
  step: "review" | "checkout";
  /** This page's path, for month paging. */
  path: string;
  /** Month the renter paged to (YYYY-MM). */
  cal?: string;
}) {
  const now = getNow();
  const { timeZone } = vehicle;
  const window = calendarWindow({ timeZone, now, tripStart: pickupAt, cal });
  const months = await loadVehicleCalendar(await createClient(), { vehicleId: vehicle.vehicleId, timeZone, from: window.from, now });
  const pickupLocal = utcToZonedLocal(pickupAt, timeZone);
  const returnLocal = utcToZonedLocal(returnAt, timeZone);
  return (
    <section id="dates" className={`${cardCls} scroll-mt-24 p-5 sm:p-6`} aria-labelledby="dates-heading" data-testid="booking-dates">
      <h2 id="dates-heading" className="flex items-center gap-2 text-xl text-gray-900">
        <CalendarDays className="size-5 text-accent" aria-hidden /> Trip dates
      </h2>
      <p className="mt-1 text-sm text-gray-600">
        {formatDateTime(pickupAt, timeZone)} to {formatDateTime(returnAt, timeZone)}. Pick new days below to re-price; availability is checked again.
      </p>
      <div className="mt-4">
        <AvailabilityCalendar
          months={months}
          selected={{ from: pickupLocal.slice(0, 10), to: utcToZonedLocal(new Date(returnAt.getTime() - 1), timeZone).slice(0, 10) }}
          picker={{
            path: "/booking/new",
            keep: { vehicleId: vehicle.vehicleId, location: vehicle.locationLabel, to: step },
            pickupTime: timeOfDay(pickupLocal),
            returnTime: timeOfDay(returnLocal),
            prevMonth: window.prevMonth,
            nextMonth: window.nextMonth,
            earliest: window.earliest,
            maxDays: MAX_RENTAL_DAYS,
            monthPath: path,
            monthKeep: {},
          }}
        />
      </div>
    </section>
  );
}
