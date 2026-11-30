import "server-only";
import { getSessionUser } from "@/lib/auth/session";
import { readGuestAccess } from "@/lib/guest-access";
import { DOCUMENT_KINDS, DOCUMENT_LABELS, type DocumentKind, type PrepTask } from "@/lib/pickup-tasks";
import type { Tables } from "@/lib/supabase/database.types";
import { createAdminClient } from "@/lib/supabase/server";
import { formatDateTime } from "@/lib/time";
import { orderDocumentKinds } from "@/server/booking/pickup-prep";
import type { VehicleListing } from "@/server/search/types";
import type { Db } from "@/server/vehicles/repository";

// Reservations made through an external source (Carrus fleet listings and
// partner feeds). They are shown like any other trip: the car, the booking,
// pickup place and instructions, directions, driver documents and messages.

export type OrderRow = Tables<"external_demo_orders">;
export type OrderAccess = { order: OrderRow; viewer: "customer" | "guest"; actorId: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Our own fleet listings (no outside company involved). */
const OWN_SOURCES = ["public-demo", "demo-external"];

export const orderHref = (orderId: string) => `/external/confirmation/${orderId}`;

/** Orders that are (or were) reservations: confirmed, or cancelled after confirming. */
export const BOOKED_ORDER_STATES = ["confirmed", "cancelled"];

/** The order's customer (signed in), or the guest whose browser made it. Booked orders only. */
export async function getOrderAccess(orderId: string): Promise<OrderAccess | null> {
  if (!UUID.test(orderId)) return null;
  const admin = createAdminClient();
  const user = await getSessionUser();
  if (user) {
    const { data } = await admin.from("external_demo_orders").select("*").eq("id", orderId).eq("customer_id", user.id).in("state", BOOKED_ORDER_STATES).maybeSingle();
    if (data) return { order: data, viewer: "customer", actorId: user.id };
  }
  if ((await readGuestAccess()).orders.includes(orderId)) {
    const { data } = await admin.from("external_demo_orders").select("*").eq("id", orderId).in("state", BOOKED_ORDER_STATES).maybeSingle();
    if (data) return { order: data, viewer: "guest", actorId: data.customer_id };
  }
  return null;
}

/** The listing as booked. Orders from before named pickup spots read "Carrus pickup spot". */
export function listingOf(order: Pick<OrderRow, "listing_snapshot">): VehicleListing {
  const l = order.listing_snapshot as unknown as VehicleListing;
  return l.locationLabel === "Demo pickup point" ? { ...l, locationLabel: "Carrus pickup spot" } : l;
}

/** Reservation reference shown to the renter. */
export function orderReference(order: Pick<OrderRow, "id" | "demo_reference">): string {
  return (order.demo_reference ?? `CX-${order.id.slice(0, 8).toUpperCase()}`).replace(/^DEMO-/, "CX-");
}

/** True for our own fleet; false for an outside company's listing (which keeps its "book with the provider" link). */
export const isOwnFleet = (order: Pick<OrderRow, "provider_key">) => OWN_SOURCES.includes(order.provider_key);

export function orderHostName(order: Pick<OrderRow, "provider_key" | "provider_name">): string {
  return isOwnFleet(order) ? "Carrus Fleet" : order.provider_name;
}

export function orderPickup(order: OrderRow): { label: string; lat: number; lng: number; instructions: string } {
  const l = listingOf(order);
  const airport = /^([A-Z]{3}) Rental Car Center$/.exec(l.locationLabel);
  const instructions = airport
    ? `Follow the signs from baggage claim to the ${airport[1]} Rental Car Center. Go to the Carrus counter, show your reservation reference and the driver's license on your profile, and the agent hands you the keys and the stall number. Walk around the car and take the pickup photos before you leave the garage. Return the car to the same Rental Car Center.`
    : `Your car is parked at ${l.locationLabel}. When you arrive, open this page and show your reservation reference and driver's license to the Carrus attendant. Walk around the car and take photos of any marks before you drive away. Return it to the same spot.`;
  return { label: l.locationLabel, lat: l.coordinates.lat, lng: l.coordinates.lng, instructions };
}

/** Driver documents are kept on the renter's profile for these reservations. */
export function orderTasks(order: Pick<OrderRow, "return_at">, have: readonly DocumentKind[], now: Date): PrepTask[] {
  if (new Date(order.return_at).getTime() < now.getTime()) return [];
  return DOCUMENT_KINDS.map((kind) => ({
    key: kind,
    title: `Upload your ${DOCUMENT_LABELS[kind].toLowerCase()}`,
    detail: kind === "drivers_license" ? "A clear photo of the front, or a PDF. Bring the same license to pickup." : "Your insurance card or declarations page (photo or PDF).",
    done: have.includes(kind),
    available: true,
  }));
}

/** Once per order, right after checkout: confirmation, and what to upload if anything is missing. */
export async function notifyOrderConfirmed(admin: Db, orderId: string): Promise<void> {
  const { data: order } = await admin.from("external_demo_orders").select("*").eq("id", orderId).eq("state", "confirmed").maybeSingle();
  if (!order) return;
  const { count } = await admin.from("notifications").select("id", { count: "exact", head: true }).eq("external_order_id", order.id).eq("kind", "booking.confirmed");
  if ((count ?? 0) > 0) return;
  const l = listingOf(order);
  const ref = orderReference(order);
  const kinds = (await orderDocumentKinds(admin, [order])).get(order.id) ?? [];
  const stillMissing = DOCUMENT_KINDS.filter((k) => !kinds.includes(k));
  const rows = [
    {
      user_id: order.customer_id,
      external_order_id: order.id,
      kind: "booking.confirmed",
      title: `Reservation confirmed: ${l.year} ${l.make} ${l.model}`,
      body: `${ref} · pickup ${formatDateTime(order.pickup_at, l.timeZone)} at ${l.locationLabel}.`,
      link: orderHref(order.id),
    },
  ];
  if (stillMissing.length) {
    rows.push({
      user_id: order.customer_id,
      external_order_id: order.id,
      kind: "booking.prep",
      title: `Before pickup: upload your ${stillMissing.map((k) => DOCUMENT_LABELS[k].toLowerCase()).join(" and ")}`,
      body: `Needed for ${ref}. They are saved to your profile and count for every trip.`,
      link: `${orderHref(order.id)}#get-ready`,
    });
  }
  await admin.from("notifications").insert(rows);
}
