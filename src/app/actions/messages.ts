"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { FormState } from "@/app/actions/auth";
import { getSessionUser } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/server";
import { getCustomerAccess } from "@/server/booking/access";
import { sendMessage } from "@/server/messages/service";
import { getConversationAccess } from "@/server/messages/conversations";

const isUuid = (s: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);

/**
 * Sends a chat message on a reservation. "as" says which page it came from:
 * the partner's reservation page uses the signed-in user; the customer's trip
 * and confirmation pages also accept the guest who booked in this browser. The
 * database works out the sender's side and refuses anyone else.
 */
export async function sendMessageAction(_prev: FormState, form: FormData): Promise<FormState> {
  const bookingId = String(form.get("bookingId") ?? "");
  const body = String(form.get("body") ?? "");
  const as = form.get("as") === "partner" ? "partner" : "customer";
  if (!isUuid(bookingId)) return { tone: "error", message: "Reservation not found.", fieldErrors: {}, values: { body } };

  let actorId: string;
  if (as === "partner") {
    const user = await getSessionUser();
    if (!user) redirect(`/login?next=${encodeURIComponent(`/partner/reservations/${bookingId}`)}`);
    actorId = user.id;
  } else {
    const access = await getCustomerAccess(bookingId);
    if (!access) {
      if (!(await getSessionUser())) redirect(`/login?next=${encodeURIComponent(`/trips/${bookingId}`)}`);
      return { tone: "error", message: "Reservation not found.", fieldErrors: {}, values: { body } };
    }
    actorId = access.actorId;
  }

  const result = await sendMessage(createAdminClient(), actorId, bookingId, body);
  if (!result.ok) return { tone: "error", message: undefined, fieldErrors: { body: result.message }, values: { body } };
  revalidatePath(`/trips/${bookingId}`);
  revalidatePath(`/bookings/${bookingId}/confirmation`);
  revalidatePath(`/partner/reservations/${bookingId}`);
  revalidatePath(`/inbox/${bookingId}`);
  revalidatePath("/inbox");
  // sentAt changes on every send so the chat box clears itself.
  return { tone: "success", fieldErrors: {}, values: { body: "", sentAt: String(Date.now()) } };
}

/** Acknowledge through the latest rendered message, leaving later arrivals unread. */
export async function markConversationReadAction(bookingId: string, through: string) {
  if (!isUuid(bookingId) || !Number.isFinite(Date.parse(through))) return;
  const access = await getConversationAccess(bookingId);
  if (!access) return;
  const { error } = await createAdminClient().from("notifications").update({ read_at: new Date().toISOString() })
    .eq("user_id", access.actorId).eq("booking_id", bookingId).eq("kind", "booking.message")
    .is("read_at", null).lte("created_at", through);
  if (error) throw new Error("Unable to mark this conversation as read.");
  revalidatePath("/inbox");
}

export async function markBookingUpdatesReadAction(bookingId: string) {
  const access = await getConversationAccess(bookingId);
  if (!access) return;
  const { error } = await createAdminClient().from("notifications").update({ read_at: new Date().toISOString() })
    .eq("booking_id", bookingId).eq("user_id", access.actorId).is("read_at", null);
  if (error) throw new Error("Unable to mark booking updates as read.");
  revalidatePath("/inbox");
  revalidatePath(`/inbox/${bookingId}`);
}
