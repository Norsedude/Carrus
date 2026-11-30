"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth/session";
import { readGuestAccess } from "@/lib/guest-access";
import { DOCUMENT_KINDS, DOCUMENT_LABELS, PAPERWORK_STATES, type DocumentKind } from "@/lib/pickup-tasks";
import { AGREEMENT_VERSION } from "@/lib/rental-agreement";
import { createAdminClient } from "@/lib/supabase/server";
import { getCustomerAccess, type CustomerAccess } from "@/server/booking/access";
import { RENTER_DOCS_BUCKET, notifyHost } from "@/server/booking/pickup-prep";
import { sniffImage } from "@/server/vehicles/photos";

export type PrepState = { tone?: "success" | "error"; message?: string };

const text = (form: FormData, key: string) => String(form.get(key) ?? "").trim();
/** Matches the bucket limit. Photos are shrunk in the browser first; PDFs must fit Vercel's 4.5 MB request cap. */
const MAX_DOCUMENT_BYTES = 10_000_000;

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

function sniffDocument(bytes: Uint8Array): { ext: string; mime: "image/jpeg" | "image/png" | "image/webp" | "application/pdf" } | null {
  const image = sniffImage(bytes);
  if (image) return image;
  if (bytes.length >= 5 && String.fromCharCode(...bytes.subarray(0, 5)) === "%PDF-") return { ext: "pdf", mime: "application/pdf" };
  return null;
}

/** Upload or replace the driver's license or proof of insurance for this reservation. */
export async function uploadRenterDocumentAction(_prev: PrepState, form: FormData): Promise<PrepState> {
  const access = await getCustomerAccess(text(form, "bookingId"));
  if (!access) return { tone: "error", message: "Reservation not found." };
  const kind = text(form, "kind") as DocumentKind;
  if (!DOCUMENT_KINDS.includes(kind)) return { tone: "error", message: "Unknown document." };
  const label = DOCUMENT_LABELS[kind];
  if (!canEditPaperwork(access.booking.state)) return { tone: "error", message: "This reservation is closed, so documents can no longer be added." };
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) return { tone: "error", message: `Choose a photo or PDF of your ${label.toLowerCase()}.` };
  if (file.size > MAX_DOCUMENT_BYTES) return { tone: "error", message: "That file is larger than 10 MB." };
  const bytes = new Uint8Array(await file.arrayBuffer());
  const type = sniffDocument(bytes.subarray(0, 16));
  if (!type) return { tone: "error", message: "Use a JPG, PNG, WebP or PDF file." };

  const admin = createAdminClient();
  const path = `${access.booking.id}/${kind}-${randomUUID()}.${type.ext}`;
  const { error: uploadError } = await admin.storage.from(RENTER_DOCS_BUCKET).upload(path, bytes, { contentType: type.mime, upsert: false });
  if (uploadError) return { tone: "error", message: "The upload failed. Try again." };

  const { data: old } = await admin.from("renter_documents").select("storage_path").eq("booking_id", access.booking.id).eq("kind", kind).maybeSingle();
  const { error } = await admin.from("renter_documents").upsert(
    { booking_id: access.booking.id, kind, storage_path: path, content_type: type.mime, size_bytes: file.size, uploaded_by: access.actorId, uploaded_at: new Date().toISOString() },
    { onConflict: "booking_id,kind" },
  );
  if (error) {
    await admin.storage.from(RENTER_DOCS_BUCKET).remove([path]);
    return { tone: "error", message: "We could not save the document. Try again." };
  }
  if (old?.storage_path) {
    const { error: removeError } = await admin.storage.from(RENTER_DOCS_BUCKET).remove([old.storage_path]);
    if (removeError) console.error("renter document cleanup failed", old.storage_path, removeError.message);
  }
  await notifyHost(admin, access.booking, "partner.document", `${label} uploaded: ${access.booking.reference}`, `The renter ${old ? "replaced" : "uploaded"} their ${label.toLowerCase()}.`);
  refresh(access);
  return { tone: "success", message: `${label} ${old ? "replaced" : "uploaded"}.` };
}

/**
 * Whose profile a driver document goes on: the signed-in account, or (no
 * session) the guest account behind a booking or order made in this browser.
 */
async function documentOwner(form: FormData): Promise<string | null> {
  const user = await getSessionUser();
  if (user) return user.id;
  const guest = await readGuestAccess();
  const admin = createAdminClient();
  const orderId = text(form, "orderId");
  if (orderId && guest.orders.includes(orderId)) {
    const { data } = await admin.from("external_demo_orders").select("customer_id").eq("id", orderId).maybeSingle();
    return data?.customer_id ?? null;
  }
  const bookingId = text(form, "bookingId");
  if (bookingId && guest.bookings.includes(bookingId)) {
    const { data } = await admin.from("bookings").select("customer_id").eq("id", bookingId).maybeSingle();
    return data?.customer_id ?? null;
  }
  return null;
}

/** Save or replace a driver document on the renter's profile. It counts for every reservation. */
export async function uploadProfileDocumentAction(_prev: PrepState, form: FormData): Promise<PrepState> {
  const owner = await documentOwner(form);
  if (!owner) return { tone: "error", message: "Sign in to save documents to your profile." };
  const kind = text(form, "kind") as DocumentKind;
  if (!DOCUMENT_KINDS.includes(kind)) return { tone: "error", message: "Unknown document." };
  const label = DOCUMENT_LABELS[kind];
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) return { tone: "error", message: `Choose a photo or PDF of your ${label.toLowerCase()}.` };
  if (file.size > MAX_DOCUMENT_BYTES) return { tone: "error", message: "That file is larger than 10 MB." };
  const bytes = new Uint8Array(await file.arrayBuffer());
  const type = sniffDocument(bytes.subarray(0, 16));
  if (!type) return { tone: "error", message: "Use a JPG, PNG, WebP or PDF file." };

  const admin = createAdminClient();
  const path = `profiles/${owner}/${kind}-${randomUUID()}.${type.ext}`;
  const { error: uploadError } = await admin.storage.from(RENTER_DOCS_BUCKET).upload(path, bytes, { contentType: type.mime, upsert: false });
  if (uploadError) return { tone: "error", message: "The upload failed. Try again." };
  const { data: old } = await admin.from("profile_documents").select("storage_path").eq("user_id", owner).eq("kind", kind).maybeSingle();
  const { error } = await admin.from("profile_documents").upsert(
    { user_id: owner, kind, storage_path: path, content_type: type.mime, size_bytes: file.size, uploaded_at: new Date().toISOString() },
    { onConflict: "user_id,kind" },
  );
  if (error) {
    await admin.storage.from(RENTER_DOCS_BUCKET).remove([path]);
    return { tone: "error", message: "We could not save the document. Try again." };
  }
  if (old?.storage_path) {
    const { error: removeError } = await admin.storage.from(RENTER_DOCS_BUCKET).remove([old.storage_path]);
    if (removeError) console.error("profile document cleanup failed", old.storage_path, removeError.message);
  }
  revalidatePath("/account");
  revalidatePath("/inbox");
  revalidatePath("/trips", "layout");
  revalidatePath("/external/confirmation", "layout");
  return { tone: "success", message: `${label} ${old ? "replaced" : "saved to your profile"}.` };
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
