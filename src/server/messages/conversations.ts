import "server-only";
import { getSessionUser } from "@/lib/auth/session";
import { readGuestAccess } from "@/lib/guest-access";
import { createAdminClient } from "@/lib/supabase/server";
import { conversationPeople, conversationScope, listConversations } from "@/server/messages/service";

async function identity() {
  const [user, guest] = await Promise.all([getSessionUser(), readGuestAccess()]);
  return { userId: user?.id ?? null, guestBookingIds: guest.bookings };
}

export async function loadConversations(page: number, view: "all" | "active" | "history" = "all") {
  return listConversations(createAdminClient(), await identity(), page, view);
}

/** Authorize both signed-in parties and the browser that made a guest booking. */
export async function getConversationAccess(id: string) {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return null;
  const who = await identity();
  const scope = conversationScope(who);
  if (!scope) return null;
  const { data, error } = await createAdminClient().from("booking_conversations").select("*").eq("id", id).or(scope).maybeSingle();
  if (error) throw new Error("Unable to load this conversation.");
  if (!data) return null;
  const viewer = who.userId && data.customer_id !== who.userId && data.host_id === who.userId ? "partner" : "customer";
  const otherId = viewer === "partner" ? data.customer_id : data.host_id;
  const people = await conversationPeople(createAdminClient(), otherId ? [otherId] : []);
  const profile = people.get(otherId!);
  return {
    booking: data,
    person: { name: profile?.name || (viewer === "partner" ? data.contact_name : data.host_name) || "Your host", avatarUrl: profile?.avatarUrl ?? null },
    viewer: viewer as "partner" | "customer",
    actorId: viewer === "partner" ? data.host_id! : data.customer_id!,
    reservationHref: viewer === "partner" ? `/partner/reservations/${id}` : data.customer_id === who.userId ? `/trips/${id}` : `/bookings/${id}/confirmation`,
  };
}
