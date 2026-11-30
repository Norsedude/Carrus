import "server-only";
import { randomUUID } from "node:crypto";
import { DOCUMENT_KINDS, DOCUMENT_LABELS, type DocumentKind } from "@/lib/pickup-tasks";
import { RENTER_DOCS_BUCKET } from "@/server/booking/pickup-prep";
import { sniffImage } from "@/server/vehicles/photos";
import type { Db } from "@/server/vehicles/repository";

// Saving a driver's license or proof of insurance. Three places a file can
// belong to:
//  - "profile": a signed-in renter's own account; counts for every booking.
//  - "booking" / "order": one reservation only. Guests always use these, since
//    a guest email can match someone else's account.
// Files are checked by content (JPG, PNG, WebP or PDF) and stored in the
// private renter-documents bucket; the server shows them through short links.

export const MAX_DOCUMENT_BYTES = 10_000_000;

export type DocumentTarget =
  | { kind: "profile"; userId: string }
  | { kind: "booking"; bookingId: string; uploadedBy: string }
  | { kind: "order"; orderId: string; uploadedBy: string };

export type CheckedFile = { bytes: Uint8Array; mime: "image/jpeg" | "image/png" | "image/webp" | "application/pdf"; ext: string; size: number };

function sniffDocument(bytes: Uint8Array): { ext: string; mime: CheckedFile["mime"] } | null {
  const image = sniffImage(bytes);
  if (image) return image;
  if (bytes.length >= 5 && String.fromCharCode(...bytes.subarray(0, 5)) === "%PDF-") return { ext: "pdf", mime: "application/pdf" };
  return null;
}

/** Reads and checks an uploaded file. Returns a message for the renter when it cannot be used. */
export async function checkDocumentFile(file: FormDataEntryValue | null, kind: DocumentKind): Promise<CheckedFile | { error: string }> {
  const label = DOCUMENT_LABELS[kind].toLowerCase();
  if (!(file instanceof File) || file.size === 0) return { error: `Add a photo or PDF of your ${label}.` };
  if (file.size > MAX_DOCUMENT_BYTES) return { error: "That file is larger than 10 MB." };
  const bytes = new Uint8Array(await file.arrayBuffer());
  const type = sniffDocument(bytes.subarray(0, 16));
  if (!type) return { error: "Use a JPG, PNG, WebP or PDF file." };
  return { bytes, mime: type.mime, ext: type.ext, size: file.size };
}

const pathFor = (target: DocumentTarget, kind: DocumentKind, ext: string) => {
  const name = `${kind}-${randomUUID()}.${ext}`;
  if (target.kind === "profile") return `profiles/${target.userId}/${name}`;
  if (target.kind === "order") return `orders/${target.orderId}/${name}`;
  return `${target.bookingId}/${name}`;
};

/** Stores the file and records it, replacing an earlier one of the same kind. Returns whether it replaced one. */
export async function saveDriverDocument(admin: Db, target: DocumentTarget, kind: DocumentKind, file: CheckedFile): Promise<{ ok: true; replaced: boolean } | { ok: false }> {
  if (!DOCUMENT_KINDS.includes(kind)) return { ok: false };
  const path = pathFor(target, kind, file.ext);
  const { error: uploadError } = await admin.storage.from(RENTER_DOCS_BUCKET).upload(path, file.bytes, { contentType: file.mime, upsert: false });
  if (uploadError) return { ok: false };
  const now = new Date().toISOString();
  let oldPath: string | null = null;
  let error: { message: string } | null = null;

  if (target.kind === "profile") {
    const { data: old } = await admin.from("profile_documents").select("storage_path").eq("user_id", target.userId).eq("kind", kind).maybeSingle();
    oldPath = old?.storage_path ?? null;
    ({ error } = await admin.from("profile_documents").upsert(
      { user_id: target.userId, kind, storage_path: path, content_type: file.mime, size_bytes: file.size, uploaded_at: now },
      { onConflict: "user_id,kind" },
    ));
  } else {
    const column = target.kind === "booking" ? "booking_id" : "external_order_id";
    const id = target.kind === "booking" ? target.bookingId : target.orderId;
    const { data: old } = await admin.from("renter_documents").select("id, storage_path").eq(column, id).eq("kind", kind).maybeSingle();
    oldPath = old?.storage_path ?? null;
    const row = { kind, storage_path: path, content_type: file.mime, size_bytes: file.size, uploaded_by: target.uploadedBy, uploaded_at: now };
    ({ error } = old
      ? await admin.from("renter_documents").update(row).eq("id", old.id)
      : await admin.from("renter_documents").insert({ ...row, [column]: id }));
  }

  if (error) {
    await admin.storage.from(RENTER_DOCS_BUCKET).remove([path]);
    return { ok: false };
  }
  if (oldPath) {
    const { error: removeError } = await admin.storage.from(RENTER_DOCS_BUCKET).remove([oldPath]);
    if (removeError) console.error("driver document cleanup failed", oldPath, removeError.message);
  }
  return { ok: true, replaced: Boolean(oldPath) };
}
