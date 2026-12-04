import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth/session";
import { getNow } from "@/lib/clock";
import { createAdminClient } from "@/lib/supabase/server";
import { createQuote } from "@/server/booking/service";
import { validateDates, type RawParams } from "@/server/search/validator";
import { getVehicleRow } from "@/server/vehicles/repository";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

/**
 * /booking/new?vehicleId=&pickup=&return=&location=&to=checkout|review
 *
 * New dates picked on the review or checkout calendar: prices the same Carrus
 * car for those dates as a fresh quote and continues on the same step. Like
 * "Reserve" on the listing, a quote creates no booking and takes no hold.
 * Problems land on the listing page, whose calendar and notices explain them.
 * (A page rather than a route handler so client-side navigation follows the redirect.)
 */
export default async function NewDatesPage({ searchParams }: { searchParams: Promise<RawParams> }) {
  const raw = await searchParams;
  const vehicleId = one(raw.vehicleId);
  const pickup = one(raw.pickup);
  const ret = one(raw.return);
  const location = one(raw.location);
  const step = one(raw.to) === "checkout" ? "checkout" : "booking";
  if (!UUID.test(vehicleId)) redirect("/search");

  const listing = (extra: Record<string, string> = {}) =>
    `/vehicles/${vehicleId}?${new URLSearchParams({ pickup, return: ret, ...(location ? { location } : {}), ...extra })}`;

  const admin = createAdminClient();
  const row = await getVehicleRow(admin, vehicleId);
  if (!row) redirect("/search");
  const dates = validateDates(pickup, ret, row.time_zone, getNow());
  if (!dates.ok) redirect(listing());

  const user = await getSessionUser();
  let quote: Awaited<ReturnType<typeof createQuote>> | null = null;
  try {
    quote = await createQuote(admin, { vehicleId, pickupAt: dates.pickupAt, returnAt: dates.returnAt, userId: user?.id ?? null });
  } catch (error) {
    console.error("[booking] quote for new dates failed", error);
  }
  if (!quote) redirect(listing({ problem: "error" }));
  if (!quote.ok) redirect(listing({ problem: "unavailable", vehicle: vehicleId }));
  redirect(`/${step}/${quote.quoteId}`);
}
