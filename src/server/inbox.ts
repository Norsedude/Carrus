import "server-only";
import { getSessionUser } from "@/lib/auth/session";
import { getNow } from "@/lib/clock";
import { readGuestAccess } from "@/lib/guest-access";
import { DOCUMENT_KINDS, PREP_STATES, prepTasks, type DocumentKind, type PrepTask } from "@/lib/pickup-tasks";
import { createAdminClient, createClient } from "@/lib/supabase/server";
import { formatDateTime } from "@/lib/time";
import { tripHome } from "@/server/booking/access";
import { BOOKED_ORDER_STATES, listingOf, orderHref, orderReference, orderTasks, type OrderRow } from "@/server/booking/external-trip";
import { orderDocumentKinds, profileDocumentKinds } from "@/server/booking/pickup-prep";
import type { VehicleSnapshot } from "@/server/booking/service";
import type { Db } from "@/server/vehicles/repository";

export type InboxNotification = { id: string; kind: string; title: string; body: string; link: string | null; read_at: string | null; created_at: string };
export type TaskGroup = { bookingId: string; reference: string; vehicle: string; pickup: string; href: string; tasks: PrepTask[] };
export type HostTask = { bookingId: string; title: string; detail: string; href: string };
export type Inbox = {
  mode: "user" | "guest" | "none";
  notifications: InboxNotification[];
  groups: TaskGroup[];
  hostTasks: HostTask[];
  /** Signed-in renters: driver documents still missing from the profile (mandatory). */
  profileMissing: DocumentKind[];
  unread: number;
};

type BookingLite = { id: string; reference: string; state: string; pickup_at: string; vehicle_snapshot: unknown; customer_id: string };
type OrderLite = Pick<OrderRow, "id" | "state" | "demo_reference" | "pickup_at" | "return_at" | "listing_snapshot" | "customer_id">;

const NOTE_FIELDS = "id, kind, title, body, link, read_at, created_at";
const ORDER_FIELDS = "id, state, demo_reference, pickup_at, return_at, listing_snapshot, customer_id";

const vehicleName = (b: BookingLite) => {
  const v = b.vehicle_snapshot as VehicleSnapshot;
  return `${v.year} ${v.make} ${v.model}`;
};

/** Agreement, documents (for the booking or on the renter's profile) and pickup photos per booking. */
export async function paperworkFor(admin: Db, bookings: Pick<BookingLite, "id" | "customer_id">[]) {
  const ids = bookings.map((b) => b.id);
  if (!ids.length) return { signed: new Set<string>(), docs: new Map<string, DocumentKind[]>(), checked: new Set<string>() };
  const [{ data: agreements }, { data: docs }, { data: checks }, profile] = await Promise.all([
    admin.from("rental_agreements").select("booking_id").in("booking_id", ids),
    admin.from("renter_documents").select("booking_id, kind").in("booking_id", ids),
    admin.from("inspections").select("booking_id").in("booking_id", ids).eq("stage", "pickup"),
    profileDocumentKinds(admin, bookings.map((b) => b.customer_id)),
  ]);
  const byBooking = new Map<string, DocumentKind[]>();
  for (const b of bookings) byBooking.set(b.id, [...(profile.get(b.customer_id) ?? [])]);
  for (const d of docs ?? []) {
    if (!d.booking_id || !(DOCUMENT_KINDS as readonly string[]).includes(d.kind)) continue;
    const list = byBooking.get(d.booking_id) ?? [];
    if (!list.includes(d.kind as DocumentKind)) list.push(d.kind as DocumentKind);
    byBooking.set(d.booking_id, list);
  }
  return { signed: new Set((agreements ?? []).map((a) => a.booking_id)), docs: byBooking, checked: new Set((checks ?? []).map((c) => c.booking_id)) };
}

async function taskGroups(admin: Db, bookings: BookingLite[], viewer: "customer" | "guest"): Promise<TaskGroup[]> {
  const open = bookings.filter((b) => (PREP_STATES as readonly string[]).includes(b.state));
  const p = await paperworkFor(admin, open);
  return open.map((b) => ({
    bookingId: b.id,
    reference: b.reference,
    vehicle: vehicleName(b),
    pickup: formatDateTime(b.pickup_at, (b.vehicle_snapshot as VehicleSnapshot).timeZone),
    href: `${viewer === "guest" ? `/bookings/${b.id}/confirmation` : `/trips/${b.id}`}#get-ready`,
    tasks: prepTasks({ state: b.state, agreementSigned: p.signed.has(b.id), documents: p.docs.get(b.id) ?? [], pickupChecked: p.checked.has(b.id) }),
  }));
}

async function orderGroups(admin: Db, orders: OrderLite[]): Promise<TaskGroup[]> {
  const now = getNow();
  const upcoming = orders.filter((o) => o.state === "confirmed" && new Date(o.return_at).getTime() >= now.getTime());
  const kinds = await orderDocumentKinds(admin, upcoming);
  return upcoming.map((o) => {
    const l = listingOf(o);
    return {
      bookingId: o.id,
      reference: orderReference(o),
      vehicle: `${l.year} ${l.make} ${l.model}`,
      pickup: formatDateTime(o.pickup_at, l.timeZone),
      href: `${orderHref(o.id)}#get-ready`,
      tasks: orderTasks(o, kinds.get(o.id) ?? [], now),
    };
  });
}

async function hostTasks(admin: Db, userId: string): Promise<HostTask[]> {
  const { data: partner } = await admin.from("partners").select("id").eq("owner_user_id", userId).maybeSingle();
  if (!partner) return [];
  const { data } = await admin
    .from("bookings")
    .select("id, reference, state, pickup_at, respond_by, vehicle_snapshot, customer_id")
    .eq("partner_id", partner.id)
    .in("state", ["pending_partner", "confirmed"])
    .order("pickup_at", { ascending: true })
    .limit(20);
  const rows = data ?? [];
  const p = await paperworkFor(admin, rows);
  return rows.map((b) => {
    const tz = (b.vehicle_snapshot as unknown as VehicleSnapshot).timeZone;
    const papers = (p.signed.has(b.id) ? 1 : 0) + (p.docs.get(b.id)?.length ?? 0);
    return b.state === "pending_partner"
      ? { bookingId: b.id, title: `Respond to request ${b.reference}`, detail: `${vehicleName(b)}. Approve or decline by ${b.respond_by ? formatDateTime(b.respond_by, tz) : "the deadline"}.`, href: `/partner/reservations/${b.id}` }
      : { bookingId: b.id, title: `Prepare ${vehicleName(b)} for ${b.reference}`, detail: `Mark it clean and full before pickup on ${formatDateTime(b.pickup_at, tz)}. Renter paperwork: ${papers} of 3.`, href: `/partner/reservations/${b.id}` };
  });
}

/** Guests: notifications for bookings and orders made in this browser, addressed to their customer only. */
async function guestNotifications(admin: Db, bookings: BookingLite[], orders: OrderLite[]): Promise<InboxNotification[]> {
  if (!bookings.length && !orders.length) return [];
  const bookingOwner = new Map(bookings.map((b) => [b.id, b.customer_id]));
  const orderOwner = new Map(orders.map((o) => [o.id, o.customer_id]));
  const [{ data: forBookings }, { data: forOrders }] = await Promise.all([
    bookings.length
      ? admin.from("notifications").select(`${NOTE_FIELDS}, booking_id, user_id`).in("booking_id", bookings.map((b) => b.id)).order("created_at", { ascending: false }).limit(80)
      : Promise.resolve({ data: [] as never[] }),
    orders.length
      ? admin.from("notifications").select(`${NOTE_FIELDS}, external_order_id, user_id`).in("external_order_id", orders.map((o) => o.id)).order("created_at", { ascending: false }).limit(40)
      : Promise.resolve({ data: [] as never[] }),
  ]);
  const pick = (n: InboxNotification): InboxNotification => ({ id: n.id, kind: n.kind, title: n.title, body: n.body, link: n.link, read_at: n.read_at, created_at: n.created_at });
  const fromBookings = (forBookings ?? [])
    .filter((n) => n.booking_id && bookingOwner.get(n.booking_id) === n.user_id)
    .map((n) => ({ ...pick(n), link: n.link?.replace(/^\/trips\/([0-9a-f-]{36})(?=$|[/?#])/i, (_m, id: string) => tripHome(id, "guest")) ?? null }));
  const fromOrders = (forOrders ?? []).filter((n) => n.external_order_id && orderOwner.get(n.external_order_id) === n.user_id).map(pick);
  return [...fromBookings, ...fromOrders].sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 50);
}

export async function guestBookingsInBrowser(admin: Db): Promise<BookingLite[]> {
  const ids = (await readGuestAccess()).bookings;
  if (!ids.length) return [];
  const { data } = await admin.from("bookings").select("id, reference, state, pickup_at, vehicle_snapshot, customer_id").in("id", ids);
  return data ?? [];
}

export async function guestOrdersInBrowser(admin: Db): Promise<OrderLite[]> {
  const ids = (await readGuestAccess()).orders;
  if (!ids.length) return [];
  const { data } = await admin.from("external_demo_orders").select(ORDER_FIELDS).in("id", ids).in("state", BOOKED_ORDER_STATES);
  return data ?? [];
}

export async function loadInbox(): Promise<Inbox> {
  const admin = createAdminClient();
  const user = await getSessionUser();
  if (user) {
    const db = await createClient();
    const [{ data: notes }, { data: mine }, { data: orders }, host, profile] = await Promise.all([
      db.from("notifications").select(NOTE_FIELDS).eq("user_id", user.id).order("created_at", { ascending: false }).limit(50),
      admin.from("bookings").select("id, reference, state, pickup_at, vehicle_snapshot, customer_id").eq("customer_id", user.id).in("state", [...PREP_STATES]).order("pickup_at", { ascending: true }).limit(20),
      admin.from("external_demo_orders").select(ORDER_FIELDS).eq("customer_id", user.id).eq("state", "confirmed").order("pickup_at", { ascending: true }).limit(20),
      user.roles.includes("partner") ? hostTasks(admin, user.id) : Promise.resolve([]),
      profileDocumentKinds(admin, [user.id]),
    ]);
    const notifications = notes ?? [];
    const [bookingGroups, extGroups] = await Promise.all([taskGroups(admin, mine ?? [], "customer"), orderGroups(admin, orders ?? [])]);
    const have = profile.get(user.id) ?? [];
    // Partners and admins who never rent are not nagged; anyone who has booked, or is a plain customer, is.
    const renter = user.roles.includes("customer") || bookingGroups.length > 0 || extGroups.length > 0;
    return {
      mode: "user",
      notifications,
      groups: [...bookingGroups, ...extGroups],
      hostTasks: host,
      profileMissing: renter ? DOCUMENT_KINDS.filter((k) => !have.includes(k)) : [],
      unread: notifications.filter((n) => !n.read_at).length,
    };
  }
  const [bookings, orders] = await Promise.all([guestBookingsInBrowser(admin), guestOrdersInBrowser(admin)]);
  if (!bookings.length && !orders.length) return { mode: "none", notifications: [], groups: [], hostTasks: [], profileMissing: [], unread: 0 };
  const sorted = [...bookings].sort((a, b) => a.pickup_at.localeCompare(b.pickup_at));
  const [notifications, groups, extGroups] = await Promise.all([guestNotifications(admin, bookings, orders), taskGroups(admin, sorted, "guest"), orderGroups(admin, orders)]);
  return { mode: "guest", notifications, groups: [...groups, ...extGroups], hostTasks: [], profileMissing: [], unread: notifications.filter((n) => !n.read_at).length };
}

/** For the header bell when nobody is signed in. */
export async function guestUnreadCount(): Promise<number | null> {
  const admin = createAdminClient();
  const [bookings, orders] = await Promise.all([guestBookingsInBrowser(admin), guestOrdersInBrowser(admin)]);
  if (!bookings.length && !orders.length) return null;
  const notes = await guestNotifications(admin, bookings, orders);
  return notes.filter((n) => !n.read_at).length;
}

/** Messages about one booking or external order, for the "Messages about this trip" card. */
export async function tripMessages(admin: Db, target: { bookingId?: string; orderId?: string }, customerId: string): Promise<InboxNotification[]> {
  const query = admin.from("notifications").select(NOTE_FIELDS).eq("user_id", customerId).order("created_at", { ascending: false }).limit(10);
  const { data } = target.bookingId ? await query.eq("booking_id", target.bookingId) : target.orderId ? await query.eq("external_order_id", target.orderId) : { data: [] };
  return data ?? [];
}
