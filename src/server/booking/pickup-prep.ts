import "server-only";
import { DOCUMENT_KINDS, prepTasks, type DocumentKind, type PrepTask } from "@/lib/pickup-tasks";
import type { BookingRow } from "@/server/booking/access";
import type { VehicleSnapshot } from "@/server/booking/service";
import type { Db } from "@/server/vehicles/repository";

export const RENTER_DOCS_BUCKET = "renter-documents";
const SIGNED_URL_SECONDS = 600;

export const DEFAULT_PICKUP_INSTRUCTIONS =
  "Meet your host at the pickup location at your pickup time. Bring the driver's license you uploaded. " +
  "Before you drive away, walk around the car with the host and take the pickup photos in Carrus; the host hands over the keys after that.";

/** "booking": uploaded for this reservation. "profile": the renter's saved driver documents, which count for every reservation. */
export type RenterDocument = { kind: DocumentKind; url: string | null; contentType: string; uploadedAt: string; source: "booking" | "profile" };
export type Paperwork = {
  agreement: { signerName: string; signedAt: string; version: string } | null;
  documents: RenterDocument[];
};

export type Host = {
  name: string;
  kind: string;
  verified: boolean;
  memberSince: string;
  avatarUrl: string | null;
  listings: number;
};

export type PickupPrep = Paperwork & {
  host: Host | null;
  pickup: { label: string; lat: number; lng: number; instructions: string; custom: boolean } | null;
  pickupChecked: boolean;
  tasks: PrepTask[];
};

type DocRow = { kind: string; storage_path: string; content_type: string; uploaded_at: string };

async function withSignedUrls(admin: Db, rows: DocRow[], source: RenterDocument["source"]): Promise<RenterDocument[]> {
  const urls = new Map<string, string>();
  if (rows.length) {
    const { data } = await admin.storage.from(RENTER_DOCS_BUCKET).createSignedUrls(rows.map((r) => r.storage_path), SIGNED_URL_SECONDS);
    for (const s of data ?? []) if (s.path && s.signedUrl) urls.set(s.path, s.signedUrl);
  }
  return rows
    .filter((r): r is DocRow & { kind: DocumentKind } => (DOCUMENT_KINDS as readonly string[]).includes(r.kind))
    .map((r) => ({ kind: r.kind, url: urls.get(r.storage_path) ?? null, contentType: r.content_type, uploadedAt: r.uploaded_at, source }));
}

/** The renter's saved driver documents (profile), with ten-minute signed links. Caller must have checked access. */
export async function loadProfileDocuments(admin: Db, userId: string): Promise<RenterDocument[]> {
  const { data } = await admin.from("profile_documents").select("kind, storage_path, content_type, uploaded_at").eq("user_id", userId);
  return withSignedUrls(admin, data ?? [], "profile");
}

/** Which driver documents each account has saved on its profile. */
export async function profileDocumentKinds(admin: Db, userIds: string[]): Promise<Map<string, DocumentKind[]>> {
  const out = new Map<string, DocumentKind[]>();
  const ids = [...new Set(userIds)];
  if (!ids.length) return out;
  const { data } = await admin.from("profile_documents").select("user_id, kind").in("user_id", ids);
  for (const d of data ?? []) {
    if (!(DOCUMENT_KINDS as readonly string[]).includes(d.kind)) continue;
    out.set(d.user_id, [...(out.get(d.user_id) ?? []), d.kind as DocumentKind]);
  }
  return out;
}

/**
 * Agreement and documents, with ten-minute signed links. A document uploaded
 * for this reservation wins; otherwise the renter's saved profile document
 * counts. Caller must have checked access.
 */
export async function loadPaperwork(admin: Db, booking: Pick<BookingRow, "id" | "customer_id">): Promise<Paperwork> {
  const [{ data: agreement }, { data: docs }, profile] = await Promise.all([
    admin.from("rental_agreements").select("signer_name, signed_at, version").eq("booking_id", booking.id).maybeSingle(),
    admin.from("renter_documents").select("kind, storage_path, content_type, uploaded_at").eq("booking_id", booking.id),
    loadProfileDocuments(admin, booking.customer_id),
  ]);
  const own = await withSignedUrls(admin, docs ?? [], "booking");
  return {
    agreement: agreement ? { signerName: agreement.signer_name, signedAt: agreement.signed_at, version: agreement.version } : null,
    documents: [...own, ...profile.filter((p) => !own.some((d) => d.kind === p.kind))],
  };
}

/** Documents for an external-source reservation: those attached to it win over the renter's profile ones. */
export async function loadOrderDocuments(admin: Db, order: { id: string; customer_id: string }): Promise<RenterDocument[]> {
  const [{ data }, profile] = await Promise.all([
    admin.from("renter_documents").select("kind, storage_path, content_type, uploaded_at").eq("external_order_id", order.id),
    loadProfileDocuments(admin, order.customer_id),
  ]);
  const own = await withSignedUrls(admin, data ?? [], "booking");
  return [...own, ...profile.filter((p) => !own.some((d) => d.kind === p.kind))];
}

/** Which documents each external-source reservation has (its own or its renter's profile). */
export async function orderDocumentKinds(admin: Db, orders: { id: string; customer_id: string }[]): Promise<Map<string, DocumentKind[]>> {
  const out = new Map<string, DocumentKind[]>();
  if (!orders.length) return out;
  const [{ data }, profile] = await Promise.all([
    admin.from("renter_documents").select("external_order_id, kind").in("external_order_id", orders.map((o) => o.id)),
    profileDocumentKinds(admin, orders.map((o) => o.customer_id)),
  ]);
  for (const o of orders) out.set(o.id, [...(profile.get(o.customer_id) ?? [])]);
  for (const d of data ?? []) {
    if (!d.external_order_id || !(DOCUMENT_KINDS as readonly string[]).includes(d.kind)) continue;
    const list = out.get(d.external_order_id) ?? [];
    if (!list.includes(d.kind as DocumentKind)) list.push(d.kind as DocumentKind);
    out.set(d.external_order_id, list);
  }
  return out;
}

/** Driver documents still missing before this renter may start the trip (pickup check). */
export async function missingDriverDocuments(admin: Db, booking: Pick<BookingRow, "id" | "customer_id">): Promise<DocumentKind[]> {
  const [{ data: own }, profile] = await Promise.all([
    admin.from("renter_documents").select("kind").eq("booking_id", booking.id),
    profileDocumentKinds(admin, [booking.customer_id]),
  ]);
  const have = new Set<string>([...(own ?? []).map((d) => d.kind), ...(profile.get(booking.customer_id) ?? [])]);
  return DOCUMENT_KINDS.filter((k) => !have.has(k));
}

/** Everything the post-booking page needs. Caller must have checked access. */
export async function loadPickupPrep(admin: Db, booking: BookingRow): Promise<PickupPrep> {
  const v = booking.vehicle_snapshot as unknown as VehicleSnapshot;
  const [paperwork, { data: car }, { data: partner }, { count: checks }] = await Promise.all([
    loadPaperwork(admin, booking),
    admin.from("vehicles").select("latitude, longitude, pickup_instructions").eq("id", booking.vehicle_id).maybeSingle(),
    admin.from("partners").select("id, display_name, kind, verification_status, created_at, owner_user_id").eq("id", booking.partner_id).maybeSingle(),
    admin.from("inspections").select("id", { count: "exact", head: true }).eq("booking_id", booking.id).eq("stage", "pickup"),
  ]);
  let host: Host | null = null;
  if (partner) {
    const [{ data: profile }, { count }] = await Promise.all([
      admin.from("profiles").select("avatar_url").eq("id", partner.owner_user_id).maybeSingle(),
      admin.from("vehicles").select("id", { count: "exact", head: true }).eq("partner_id", partner.id).eq("lifecycle_status", "published"),
    ]);
    host = {
      name: partner.display_name.replace(/ \((CUSTOMER|PARTNER)-\d+\)$/, ""),
      kind: partner.kind,
      verified: partner.verification_status === "verified",
      memberSince: partner.created_at,
      avatarUrl: profile?.avatar_url ?? null,
      listings: count ?? 0,
    };
  }
  const pickupChecked = (checks ?? 0) > 0;
  const custom = Boolean(car?.pickup_instructions?.trim());
  return {
    ...paperwork,
    host,
    pickup: car ? { label: v.locationLabel, lat: car.latitude, lng: car.longitude, instructions: custom ? car.pickup_instructions!.trim() : DEFAULT_PICKUP_INSTRUCTIONS, custom } : null,
    pickupChecked,
    tasks: prepTasks({
      state: booking.state,
      agreementSigned: Boolean(paperwork.agreement),
      documents: paperwork.documents.map((d) => d.kind),
      pickupChecked,
    }),
  };
}

/** Once per booking: tell the renter what to do before pickup. */
export async function notifyPickupPrep(admin: Db, bookingId: string): Promise<void> {
  const { data: b } = await admin.from("bookings").select("id, reference, customer_id, state").eq("id", bookingId).maybeSingle();
  if (!b || !["pending_partner", "confirmed", "ready_for_pickup"].includes(b.state)) return;
  const { count } = await admin.from("notifications").select("id", { count: "exact", head: true }).eq("booking_id", b.id).eq("kind", "booking.prep");
  if ((count ?? 0) > 0) return;
  const missing = await missingDriverDocuments(admin, b);
  const docs = missing.map((k) => (k === "drivers_license" ? "your driver's license" : "proof of insurance"));
  await admin.from("notifications").insert({
    user_id: b.customer_id,
    booking_id: b.id,
    kind: "booking.prep",
    title: `Before pickup: ${1 + missing.length} ${missing.length ? "steps" : "step"} for ${b.reference}`,
    body: `Sign the rental agreement${docs.length ? ` and upload ${docs.join(" and ")}` : ""}. At pickup you will take photos of the car.`,
    link: `/bookings/${b.id}/confirmation#get-ready`,
  });
}

/** A short in-app message to the partner who owns the booking. */
export async function notifyHost(admin: Db, booking: Pick<BookingRow, "id" | "partner_id">, kind: string, title: string, body: string): Promise<void> {
  const { data: partner } = await admin.from("partners").select("owner_user_id").eq("id", booking.partner_id).maybeSingle();
  if (!partner) return;
  await admin.from("notifications").insert({ user_id: partner.owner_user_id, booking_id: booking.id, kind, title, body, link: `/partner/reservations/${booking.id}` });
}
