import "server-only";
import { getSessionUser } from "@/lib/auth/session";
import { readGuestAccess } from "@/lib/guest-access";
import type { Tables } from "@/lib/supabase/database.types";
import { createAdminClient } from "@/lib/supabase/server";

export type BookingRow = Tables<"bookings">;

export type CustomerAccess = {
  booking: BookingRow;
  /** "guest" = no session; this browser made the booking (signed cookie). */
  viewer: "customer" | "guest";
  /** The account the booking is filed under (guests have a password-less one). */
  actorId: string;
  /** Where this viewer sees the trip. */
  home: string;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const tripHome = (bookingId: string, viewer: CustomerAccess["viewer"]) =>
  viewer === "guest" ? `/bookings/${bookingId}/confirmation` : `/trips/${bookingId}`;

/**
 * The booking's customer: the signed-in owner, or a guest whose browser holds
 * the signed cookie for this booking. Anyone else gets null.
 */
export async function getCustomerAccess(bookingId: string): Promise<CustomerAccess | null> {
  if (!UUID.test(bookingId)) return null;
  const admin = createAdminClient();
  const user = await getSessionUser();
  if (user) {
    const { data } = await admin.from("bookings").select("*").eq("id", bookingId).eq("customer_id", user.id).maybeSingle();
    if (data) return { booking: data, viewer: "customer", actorId: user.id, home: tripHome(data.id, "customer") };
  }
  if ((await readGuestAccess()).bookings.includes(bookingId)) {
    const { data } = await admin.from("bookings").select("*").eq("id", bookingId).maybeSingle();
    // Signed in as someone else (or not at all): the guest view of this booking.
    if (data) return { booking: data, viewer: "guest", actorId: data.customer_id, home: tripHome(data.id, "guest") };
  }
  return null;
}
