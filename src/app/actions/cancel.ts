"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth/session";
import { readGuestAccess } from "@/lib/guest-access";
import { createAdminClient } from "@/lib/supabase/server";
import type { CancelRole } from "@/server/booking/cancellation";

const text = (form: FormData, key: string) => String(form.get(key) ?? "").trim();
const UUID = /^[0-9a-f-]{36}$/i;

/**
 * Cancel a reservation as its customer (signed in, or the guest who booked it
 * in this browser), its partner, or an admin. Who the caller is gets decided
 * here; cancel_booking re-checks ownership and applies the refund rules.
 */
export async function cancelBookingAction(form: FormData) {
  const bookingId = text(form, "bookingId");
  const back = text(form, "back");
  const backPath = /^\/(trips|bookings|partner\/reservations|admin\/reservations)\/[0-9a-f-]{36}(\/confirmation)?$/i.test(back) ? back : "/trips";
  if (!UUID.test(bookingId)) redirect(backPath);
  // A form that needs another try reopens the panel and scrolls back to it.
  const withResult = (r: string) => `${backPath}?cancel=${r}${r === "confirm" || r === "reason" ? "#cancel" : ""}`;
  if (form.get("confirm") !== "on") redirect(withResult("confirm"));

  const admin = createAdminClient();
  const { data: booking } = await admin.from("bookings").select("id, customer_id, partner_id").eq("id", bookingId).maybeSingle();
  if (!booking) redirect(withResult("error"));

  const user = await getSessionUser();
  let role: CancelRole | null = null;
  let actor: string | null = null;
  const requested = text(form, "as");
  if (user && requested === "admin" && user.roles.includes("admin")) {
    role = "admin";
    actor = user.id;
  } else if (user && requested === "partner") {
    const { data: partner } = await admin.from("partners").select("owner_user_id").eq("id", booking.partner_id).maybeSingle();
    if (partner?.owner_user_id === user.id) role = "partner";
    else if (user.roles.includes("admin")) role = "admin";
    actor = user.id;
  } else if (user && booking.customer_id === user.id) {
    role = "customer";
    actor = user.id;
  } else if ((await readGuestAccess()).bookings.includes(bookingId)) {
    // The guest who booked in this browser, even if now signed in as someone else.
    role = "customer";
    actor = booking.customer_id;
  }
  if (!role || !actor) redirect(withResult("error"));

  const { data, error } = await admin.rpc("cancel_booking", { _booking: bookingId, _actor: actor, _role: role, _reason: text(form, "reason").slice(0, 300) || undefined });
  if (error) redirect(withResult(error.message.includes("reason is required") ? "reason" : "error"));
  const status = String((data as { status?: string } | null)?.status ?? "error");
  revalidatePath("/trips");
  revalidatePath("/partner");
  revalidatePath(backPath);
  redirect(withResult(status === "cancelled" ? "done" : "not_cancellable"));
}

/**
 * Cancel a Carrus Fleet (external) reservation as its customer: signed in, or
 * the guest whose browser made it. cancel_external_order re-checks ownership
 * and applies the refund rules.
 */
export async function cancelOrderAction(form: FormData) {
  const orderId = text(form, "orderId");
  if (!UUID.test(orderId)) redirect("/trips");
  const back = `/external/confirmation/${orderId}`;
  const withResult = (r: string) => `${back}?cancel=${r}${r === "confirm" ? "#cancel" : ""}`;
  if (form.get("confirm") !== "on") redirect(withResult("confirm"));

  const admin = createAdminClient();
  const { data: order } = await admin.from("external_demo_orders").select("id, customer_id").eq("id", orderId).maybeSingle();
  if (!order) redirect(withResult("error"));
  const user = await getSessionUser();
  const owner = (user && order.customer_id === user.id) || (await readGuestAccess()).orders.includes(orderId);
  if (!owner) redirect(withResult("error"));

  const { data, error } = await admin.rpc("cancel_external_order", { _order: orderId, _actor: order.customer_id, _reason: text(form, "reason").slice(0, 300) || undefined });
  if (error) redirect(withResult("error"));
  const status = String((data as { status?: string } | null)?.status ?? "error");
  revalidatePath("/trips");
  revalidatePath("/inbox");
  revalidatePath(back);
  redirect(withResult(status === "cancelled" ? "done" : "not_cancellable"));
}
