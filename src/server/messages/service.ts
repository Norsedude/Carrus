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

/** The conversation, oldest first. Pass a client that may read this reservation. */
export async function getMessages(db: Db, bookingId: string): Promise<ChatMessage[]> {
  const { data } = await db.from("booking_messages").select("id, sender_role, body, created_at").eq("booking_id", bookingId).order("created_at").limit(500);
  return (data ?? []).map((m) => ({ id: m.id, senderRole: m.sender_role as ChatMessage["senderRole"], body: m.body, createdAt: m.created_at }));
}
