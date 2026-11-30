"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth/session";
import { readGuestAccess } from "@/lib/guest-access";
import { DOCUMENT_KINDS, DOCUMENT_LABELS, PAPERWORK_STATES, type DocumentKind } from "@/lib/pickup-tasks";
import { AGREEMENT_VERSION } from "@/lib/rental-agreement";
import { createAdminClient } from "@/lib/supabase/server";
import { getCustomerAccess, type CustomerAccess } from "@/server/booking/access";
import { notifyHost } from "@/server/booking/pickup-prep";
import { checkDocumentFile, saveDriverDocument, type DocumentTarget } from "@/server/driver-documents";

export type PrepState = { tone?: "success" | "error"; message?: string };

const text = (form: FormData, key: string) => String(form.get(key) ?? "").trim();

function refresh(access: CustomerAccess) {
  revalidatePath(access.home);
  revalidatePath(`/bookings/${access.booking.id}/confirmation`);
  revalidatePath(`/partner/reservations/${access.booking.id}`);
  revalidatePath("/inbox");
}

const canEditPaperwork = (state: string) => (PAPERWORK_STATES as readonly string[]).includes(state);

/** The renter (signed in, or the guest who booked in this browser) signs the rental agreement once. */
export async function signAgreementAction(_prev: PrepState, form: FormData): Promise<PrepState> {
  const access = await getCustomerAccess(text(form, "bookingId"));
  if (!access) return { tone: "error", message: "Reservation not found." };
  if (!canEditPaperwork(access.booking.state)) return { tone: "error", message: "This reservation is closed, so nothing can be signed." };
  const signerName = text(form, "signerName");
  if (signerName.length < 2 || signerName.length > 80) return { tone: "error", message: "Type your full name to sign." };
  if (form.get("agree") !== "on") return { tone: "error", message: "Tick the box to confirm you agree." };

  const admin = createAdminClient();
  const { error } = await admin.from("rental_agreements").insert({
    booking_id: access.booking.id,
    version: AGREEMENT_VERSION,
    signer_name: signerName,
    signed_by: access.actorId,
  });
  if (error && error.code !== "23505") return { tone: "error", message: "We could not save your signature. Try again." };
  if (!error) {
    await notifyHost(admin, access.booking, "partner.agreement", `Agreement signed: ${access.booking.reference}`, `${signerName} signed the rental agreement.`);
  }
  refresh(access);
  return { tone: "success", message: error ? "This agreement was already signed." : "Rental agreement signed." };
}

/** Upload or replace the driver's license or proof of insurance for this reservation. */
export async function uploadRenterDocumentAction(_prev: PrepState, form: FormData): Promise<PrepState> {
  const access = await getCustomerAccess(text(form, "bookingId"));
  if (!access) return { tone: "error", message: "Reservation not found." };
  const kind = text(form, "kind") as DocumentKind;
  if (!DOCUMENT_KINDS.includes(kind)) return { tone: "error", message: "Unknown document." };
  const label = DOCUMENT_LABELS[kind];
  if (!canEditPaperwork(access.booking.state)) return { tone: "error", message: "This reservation is closed, so documents can no longer be added." };
  const file = await checkDocumentFile(form.get("file"), kind);
  if ("error" in file) return { tone: "error", message: file.error };

  const admin = createAdminClient();
  const saved = await saveDriverDocument(admin, { kind: "booking", bookingId: access.booking.id, uploadedBy: access.actorId }, kind, file);
  if (!saved.ok) return { tone: "error", message: "We could not save the document. Try again." };
  await notifyHost(admin, access.booking, "partner.document", `${label} uploaded: ${access.booking.reference}`, `The renter ${saved.replaced ? "replaced" : "uploaded"} their ${label.toLowerCase()}.`);
  refresh(access);
  return { tone: "success", message: `${label} ${saved.replaced ? "replaced" : "uploaded"}.` };
}

/**
 * Where a driver document goes: a signed-in renter's own profile (counts for
 * every trip). Without a session, a guest may only add it to a booking or
 * order made in this browser, never to an account profile.
 */
async function documentTarget(form: FormData): Promise<DocumentTarget | null> {
  const user = await getSessionUser();
  const guest = await readGuestAccess();
  const admin = createAdminClient();
  const orderId = text(form, "orderId");
  const bookingId = text(form, "bookingId");
  // A reservation owned by someone else (a guest booking made in this browser
  // while signed in as another account) keeps its documents on that reservation.
  if (orderId) {
    const { data } = await admin.from("external_demo_orders").select("customer_id").eq("id", orderId).maybeSingle();
    if (data && user && data.customer_id === user.id) return { kind: "profile", userId: user.id };
    if (data && guest.orders.includes(orderId)) return { kind: "order", orderId, uploadedBy: data.customer_id };
    return null;
  }
  if (bookingId) {
    const { data } = await admin.from("bookings").select("customer_id").eq("id", bookingId).maybeSingle();
    if (data && user && data.customer_id === user.id) return { kind: "profile", userId: user.id };
    if (data && guest.bookings.includes(bookingId)) return { kind: "booking", bookingId, uploadedBy: data.customer_id };
    return null;
  }
  return user ? { kind: "profile", userId: user.id } : null;
}

/** Save or replace a driver document: on the profile when signed in, else on the guest's reservation. */
export async function uploadProfileDocumentAction(_prev: PrepState, form: FormData): Promise<PrepState> {
  const target = await documentTarget(form);
  if (!target) return { tone: "error", message: "Reservation not found. Sign in to save documents to your profile." };
  const kind = text(form, "kind") as DocumentKind;
  if (!DOCUMENT_KINDS.includes(kind)) return { tone: "error", message: "Unknown document." };
  const label = DOCUMENT_LABELS[kind];
  const file = await checkDocumentFile(form.get("file"), kind);
  if ("error" in file) return { tone: "error", message: file.error };

  const admin = createAdminClient();
  const saved = await saveDriverDocument(admin, target, kind, file);
  if (!saved.ok) return { tone: "error", message: "We could not save the document. Try again." };
  // Uploaded from a trip page: tell that booking's host, and refresh its pages.
  const access = text(form, "bookingId") ? await getCustomerAccess(text(form, "bookingId")) : null;
  if (access) {
    await notifyHost(admin, access.booking, "partner.document", `${label} uploaded: ${access.booking.reference}`, `The renter ${saved.replaced ? "replaced" : "uploaded"} their ${label.toLowerCase()}.`);
    refresh(access);
  }
  revalidatePath("/account");
  revalidatePath("/inbox");
  revalidatePath("/trips", "layout");
  revalidatePath("/external/confirmation", "layout");
  const where = target.kind === "profile" ? "saved to your profile" : "saved to this reservation";
  return { tone: "success", message: `${label} ${saved.replaced ? "replaced" : where}.` };
}

/** Guests have no account session: mark read the messages for bookings and orders made in this browser. */
export async function markGuestInboxReadAction() {
  const { bookings: ids, orders } = await readGuestAccess();
  const admin = createAdminClient();
  const now = new Date().toISOString();
  if (ids.length) {
    const { data: bookings } = await admin.from("bookings").select("id, customer_id").in("id", ids);
    await Promise.all(
      (bookings ?? []).map((b) => admin.from("notifications").update({ read_at: now }).eq("booking_id", b.id).eq("user_id", b.customer_id).is("read_at", null)),
    );
  }
  if (orders.length) {
    const { data: rows } = await admin.from("external_demo_orders").select("id, customer_id").in("id", orders);
    await Promise.all(
      (rows ?? []).map((o) => admin.from("notifications").update({ read_at: now }).eq("external_order_id", o.id).eq("user_id", o.customer_id).is("read_at", null)),
    );
  }
  revalidatePath("/", "layout");
  redirect("/inbox");
}
