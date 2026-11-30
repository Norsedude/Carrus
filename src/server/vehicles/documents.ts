import "server-only";
import type { Db } from "@/server/vehicles/repository";
import { sniffImage } from "@/server/vehicles/photos";

// Listing paperwork (registration, insurance, other) kept in a private bucket.

export const VEHICLE_DOCS_BUCKET = "vehicle-documents";
export const VEHICLE_DOC_KINDS = ["registration", "insurance", "other"] as const;
export type VehicleDocKind = (typeof VEHICLE_DOC_KINDS)[number];
export const VEHICLE_DOC_LABELS: Record<VehicleDocKind, string> = { registration: "Registration", insurance: "Proof of insurance", other: "Other document" };
export const MAX_VEHICLE_DOCS = 6;
/** Uploads go through a server action, which Vercel caps at 4.5 MB per request. */
export const MAX_VEHICLE_DOC_BYTES = 4_000_000;

export type CheckedDocument = { bytes: Uint8Array; mime: "image/jpeg" | "image/png" | "image/webp" | "application/pdf"; ext: string };

/** Detects the real file type from its first bytes, not its name. */
export function checkVehicleDocument(bytes: Uint8Array): CheckedDocument | null {
  const image = sniffImage(bytes.subarray(0, 16));
  if (image) return { bytes, mime: image.mime, ext: image.ext };
  if (bytes.length >= 5 && String.fromCharCode(...bytes.subarray(0, 5)) === "%PDF-") return { bytes, mime: "application/pdf", ext: "pdf" };
  return null;
}

export type VehicleDocView = { id: string; kind: VehicleDocKind; label: string; fileName: string; url: string | null; uploadedAt: string };

/** The listing's documents with 10-minute signed links (call with the server client). */
export async function vehicleDocuments(viewer: Db, admin: Db, vehicleIds: string[]): Promise<Map<string, VehicleDocView[]>> {
  const out = new Map<string, VehicleDocView[]>();
  if (vehicleIds.length === 0) return out;
  const { data } = await viewer.from("vehicle_documents").select("id, vehicle_id, kind, file_name, storage_path, uploaded_at").in("vehicle_id", vehicleIds).order("uploaded_at");
  const rows = data ?? [];
  const signed = rows.length ? (await admin.storage.from(VEHICLE_DOCS_BUCKET).createSignedUrls(rows.map((r) => r.storage_path), 600)).data ?? [] : [];
  const urlFor = new Map(signed.map((s) => [s.path, s.signedUrl]));
  for (const r of rows) {
    const kind = (VEHICLE_DOC_KINDS as readonly string[]).includes(r.kind) ? (r.kind as VehicleDocKind) : "other";
    const list = out.get(r.vehicle_id) ?? [];
    list.push({ id: r.id, kind, label: VEHICLE_DOC_LABELS[kind], fileName: r.file_name, url: urlFor.get(r.storage_path) ?? null, uploadedAt: r.uploaded_at });
    out.set(r.vehicle_id, list);
  }
  return out;
}
