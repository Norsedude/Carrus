import { buildCalendar, type CalendarMonth } from "@/server/vehicles/calendar";
import type { Db } from "@/server/vehicles/repository";

/**
 * Two months of a Carrus car's availability starting at `from`'s month: days
 * inside the host's availability windows, minus days with a booking. Shared by
 * the listing page and the review and checkout pages.
 */
export async function loadVehicleCalendar(db: Db, input: { vehicleId: string; timeZone: string; from: Date; now: Date }): Promise<CalendarMonth[]> {
  const DAY = 86_400_000;
  const [{ data: windowRows }, { data: busyRows }] = await Promise.all([
    db.from("availability_windows").select("start_at, end_at").eq("vehicle_id", input.vehicleId),
    // Wide enough to cover both whole months shown, whatever day `from` falls on.
    db.rpc("vehicle_busy_periods", {
      _vehicle: input.vehicleId,
      _from: new Date(input.from.getTime() - 40 * DAY).toISOString(),
      _to: new Date(input.from.getTime() + 70 * DAY).toISOString(),
    }),
  ]);
  return buildCalendar({
    from: input.from,
    months: 2,
    timeZone: input.timeZone,
    now: input.now,
    windows: (windowRows ?? []).map((w) => ({ start: new Date(w.start_at), end: new Date(w.end_at) })),
    busy: ((busyRows ?? []) as { start_at: string; end_at: string }[]).map((b) => ({ start: new Date(b.start_at), end: new Date(b.end_at) })),
  });
}
