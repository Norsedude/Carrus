import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";

// Chat between a reservation's customer and its host (an individual owner or a
// fleet company). Sending takes the privileged client and an already-
// authenticated user id; send_booking_message decides whether that user is the
// customer or the partner, checks the conversation is open, and notifies the
// other side (supabase/migrations/20261206000001_booking_messages.sql).

type Db = SupabaseClient<Database>;

export const MAX_MESSAGE_LENGTH = 2000;

export type ChatMessage = { id: string; senderRole: "customer" | "partner"; body: string; createdAt: string };
export type SendResult = { ok: true } | { ok: false; message: string };

/** Live reservations, and completed ones for 30 days after the return. Mirrors private.chat_open. */
export function chatOpen(b: { state: string; returned_at: string | null; return_at: string }, now: Date): boolean {
  if (["pending_partner", "confirmed", "ready_for_pickup", "active"].includes(b.state)) return true;
  if (b.state !== "completed") return false;
  const ended = new Date(b.returned_at ?? b.return_at).getTime();
  return ended > now.getTime() - 30 * 86_400_000;
}

/** Checks a message before it is sent; the database checks again. */
export function checkMessage(raw: string): { ok: true; body: string } | { ok: false; message: string } {
  const body = raw.trim();
  if (body.length === 0) return { ok: false, message: "Write a message first." };
  if (body.length > MAX_MESSAGE_LENGTH) return { ok: false, message: "Keep messages under 2,000 characters." };
  return { ok: true, body };
}

export async function sendMessage(admin: Db, actorId: string, bookingId: string, raw: string): Promise<SendResult> {
  const checked = checkMessage(raw);
  if (!checked.ok) return checked;
  const { error } = await admin.rpc("send_booking_message", { _actor: actorId, _booking: bookingId, _body: checked.body });
  if (!error) return { ok: true };
  for (const known of ["Messaging is closed for this reservation", "Write a message first.", "Keep messages under 2,000 characters.", "You are sending messages too quickly. Wait a few minutes."]) {
    if (error.message.includes(known)) return { ok: false, message: known.endsWith(".") ? known : `${known}.` };
  }
  if (error.message.includes("Reservation not found")) return { ok: false, message: "Reservation not found." };
  return { ok: false, message: "We could not send the message. Try again." };
}

/** Latest messages, displayed oldest first. Pass an authorized client. */
export async function getMessages(db: Db, bookingId: string): Promise<ChatMessage[]> {
  return (await getMessagePage(db, bookingId, 500)).messages;
}

/** Expand history in pages; never hide new messages behind the oldest 500. */
export async function getMessagePage(db: Db, bookingId: string, limit = 100) {
  const rows: ChatMessage[] = [];
  // PostgREST caps each response at 1,000 rows, including large range requests.
  for (let offset = 0; offset <= limit; offset += 1000) {
    const { data, error } = await db.from("booking_messages").select("id, sender_role, body, created_at")
      .eq("booking_id", bookingId).order("created_at", { ascending: false }).order("id", { ascending: false })
      .range(offset, Math.min(offset + 999, limit));
    if (error) throw new Error("Unable to load messages. Please try again.");
    rows.push(...(data ?? []).map((m) => ({ id: m.id, senderRole: m.sender_role as ChatMessage["senderRole"], body: m.body, createdAt: m.created_at })));
    if ((data?.length ?? 0) < 1000) break;
  }
  return { messages: rows.slice(0, limit).reverse(), hasOlder: rows.length > limit };
}

export type ConversationIdentity = { userId: string | null; guestBookingIds: string[] };
export type ConversationPerson = { name: string; avatarUrl: string | null };

/** Only IDs from already-authorized conversations belong here. Never return private profile fields. */
export async function conversationPeople(admin: Db, ids: string[]) {
  const unique = [...new Set(ids)];
  if (!unique.length) return new Map<string, ConversationPerson>();
  const { data, error } = await admin.from("profiles").select("id, display_name, avatar_url").in("id", unique);
  if (error) throw new Error("Unable to load conversation profiles.");
  return new Map((data ?? []).map((p) => [p.id, { name: p.display_name.trim(), avatarUrl: p.avatar_url }]));
}
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Only server-verified identities and signed guest cookies may be passed here. */
export function conversationScope(who: ConversationIdentity) {
  const filters: string[] = [];
  if (who.userId && uuid.test(who.userId)) filters.push(`customer_id.eq.${who.userId}`, `host_id.eq.${who.userId}`);
  const guests = who.guestBookingIds.filter((id) => uuid.test(id));
  if (guests.length) filters.push(`id.in.(${guests.join(",")})`);
  return filters.join(",");
}

/** A booking is its conversation, including bookings with no messages yet. */
export async function listConversations(admin: Db, who: ConversationIdentity, page = 1, view: "all" | "active" | "history" = "all") {
  const scope = conversationScope(who);
  if (!scope) return { conversations: [], hasMore: false };
  const offset = (page - 1) * 20;
  let query = admin.from("booking_conversations").select("*").or(scope);
  if (view === "active") query = query.in("state", ["pending_partner", "confirmed", "ready_for_pickup", "active"]);
  if (view === "history") query = query.not("state", "in", "(pending_partner,confirmed,ready_for_pickup,active)");
  const { data, error } = await query
    .order("updated_at", { ascending: false }).order("id", { ascending: false }).range(offset, offset + 20);
  if (error) throw new Error("Unable to load conversations. Please try again.");
  const rows = (data ?? []).slice(0, 20);
  const people = await conversationPeople(admin, rows.map((b) =>
    (!!who.userId && b.customer_id !== who.userId && b.host_id === who.userId ? b.customer_id : b.host_id)!).filter(Boolean));
  return {
    conversations: rows.map((b) => {
      const host = !!who.userId && b.customer_id !== who.userId && b.host_id === who.userId;
      const profile = people.get((host ? b.customer_id : b.host_id)!);
      return { ...b, viewer: host ? "partner" as const : "customer" as const, unread: host ? b.host_unread : b.customer_unread,
        person: { name: profile?.name || (host ? b.contact_name : b.host_name) || (host ? "Your renter" : "Your host"), avatarUrl: profile?.avatarUrl ?? null } };
    }),
    hasMore: (data?.length ?? 0) > 20,
  };
}
