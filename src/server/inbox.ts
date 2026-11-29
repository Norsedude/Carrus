import "server-only";
import { getSessionUser } from "@/lib/auth/session";
import { readGuestAccess } from "@/lib/guest-access";
import { DOCUMENT_KINDS, PREP_STATES, prepTasks, type DocumentKind, type PrepTask } from "@/lib/pickup-tasks";
import { createAdminClient, createClient } from "@/lib/supabase/server";
import { formatDateTime } from "@/lib/time";
import { tripHome } from "@/server/booking/access";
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
  unread: number;
};

type BookingLite = { id: string; reference: string; state: string; pickup_at: string; vehicle_snapshot: unknown };

const vehicleName = (b: BookingLite) => {
  const v = b.vehicle_snapshot as VehicleSnapshot;
  return `${v.year} ${v.make} ${v.model}`;
};

async function paperworkFor(admin: Db, ids: string[]) {
  if (!ids.length) return { signed: new Set<string>(), docs: new Map<string, DocumentKind[]>(), checked: new Set<string>() };
  const [{ data: agreements }, { data: docs }, { data: checks }] = await Promise.all([
    admin.from("rental_agreements").select("booking_id").in("booking_id", ids),
    admin.from("renter_documents").select("booking_id, kind").in("booking_id", ids),
    admin.from("inspections").select("booking_id").in("booking_id", ids).eq("stage", "pickup"),
  ]);
  const byBooking = new Map<string, DocumentKind[]>();
  for (const d of docs ?? []) {
    if (!(DOCUMENT_KINDS as readonly string[]).includes(d.kind)) continue;
    byBooking.set(d.booking_id, [...(byBooking.get(d.booking_id) ?? []), d.kind as DocumentKind]);
  }
  return { signed: new Set((agreements ?? []).map((a) => a.booking_id)), docs: byBooking, checked: new Set((checks ?? []).map((c) => c.booking_id)) };
}

async function taskGroups(admin: Db, bookings: BookingLite[], viewer: "customer" | "guest"): Promise<TaskGroup[]> {
  const open = bookings.filter((b) => (PREP_STATES as readonly string[]).includes(b.state));
  const p = await paperworkFor(admin, open.map((b) => b.id));
  return open.map((b) => ({
    bookingId: b.id,
    reference: b.reference,
    vehicle: vehicleName(b),
    pickup: formatDateTime(b.pickup_at, (b.vehicle_snapshot as VehicleSnapshot).timeZone),
    href: `${viewer === "guest" ? `/bookings/${b.id}/confirmation` : `/trips/${b.id}`}#get-ready`,
    tasks: prepTasks({ state: b.state, agreementSigned: p.signed.has(b.id), documents: p.docs.get(b.id) ?? [], pickupChecked: p.checked.has(b.id) }),
  }));
}

async function hostTasks(admin: Db, userId: string): Promise<HostTask[]> {
  const { data: partner } = await admin.from("partners").select("id").eq("owner_user_id", userId).maybeSingle();
  if (!partner) return [];
  const { data } = await admin
    .from("bookings")
    .select("id, reference, state, pickup_at, respond_by, vehicle_snapshot")
    .eq("partner_id", partner.id)
    .in("state", ["pending_partner", "confirmed"])
    .order("pickup_at", { ascending: true })
    .limit(20);
  const rows = data ?? [];
  const p = await paperworkFor(admin, rows.map((b) => b.id));
  return rows.map((b) => {
    const tz = (b.vehicle_snapshot as unknown as VehicleSnapshot).timeZone;
    const papers = (p.signed.has(b.id) ? 1 : 0) + (p.docs.get(b.id)?.length ?? 0);
    return b.state === "pending_partner"
      ? { bookingId: b.id, title: `Respond to request ${b.reference}`, detail: `${vehicleName(b)}. Approve or decline by ${b.respond_by ? formatDateTime(b.respond_by, tz) : "the deadline"}.`, href: `/partner/reservations/${b.id}` }
      : { bookingId: b.id, title: `Prepare ${vehicleName(b)} for ${b.reference}`, detail: `Mark it clean and full before pickup on ${formatDateTime(b.pickup_at, tz)}. Renter paperwork: ${papers} of 3.`, href: `/partner/reservations/${b.id}` };
  });
}

/** Guests: notifications for bookings made in this browser, addressed to that booking's customer only. */
async function guestNotifications(admin: Db, bookings: (BookingLite & { customer_id: string })[]): Promise<InboxNotification[]> {
  if (!bookings.length) return [];
  const owner = new Map(bookings.map((b) => [b.id, b.customer_id]));
  const { data } = await admin
    .from("notifications")
    .select("id, kind, title, body, link, read_at, created_at, booking_id, user_id")
    .in("booking_id", bookings.map((b) => b.id))
    .order("created_at", { ascending: false })
    .limit(80);
  return (data ?? [])
    .filter((n) => n.booking_id && owner.get(n.booking_id) === n.user_id)
    .slice(0, 50)
    .map((n) => ({ ...n, link: n.link?.replace(/^\/trips\/([0-9a-f-]{36})(?=$|[/?#])/i, (_m, id: string) => tripHome(id, "guest")) ?? null }));
}

export async function guestBookingsInBrowser(admin: Db) {
  const ids = (await readGuestAccess()).bookings;
  if (!ids.length) return [];
  const { data } = await admin.from("bookings").select("id, reference, state, pickup_at, vehicle_snapshot, customer_id").in("id", ids);
  return data ?? [];
}

export async function loadInbox(): Promise<Inbox> {
  const admin = createAdminClient();
  const user = await getSessionUser();
  if (user) {
    const db = await createClient();
    const [{ data: notes }, { data: mine }, host] = await Promise.all([
      db.from("notifications").select("id, kind, title, body, link, read_at, created_at").eq("user_id", user.id).order("created_at", { ascending: false }).limit(50),
      admin.from("bookings").select("id, reference, state, pickup_at, vehicle_snapshot").eq("customer_id", user.id).in("state", [...PREP_STATES]).order("pickup_at", { ascending: true }).limit(20),
      user.roles.includes("partner") ? hostTasks(admin, user.id) : Promise.resolve([]),
    ]);
    const notifications = notes ?? [];
    return { mode: "user", notifications, groups: await taskGroups(admin, mine ?? [], "customer"), hostTasks: host, unread: notifications.filter((n) => !n.read_at).length };
  }
  const bookings = await guestBookingsInBrowser(admin);
  if (!bookings.length) return { mode: "none", notifications: [], groups: [], hostTasks: [], unread: 0 };
  const sorted = [...bookings].sort((a, b) => a.pickup_at.localeCompare(b.pickup_at));
  const [notifications, groups] = await Promise.all([guestNotifications(admin, bookings), taskGroups(admin, sorted, "guest")]);
  return { mode: "guest", notifications, groups, hostTasks: [], unread: notifications.filter((n) => !n.read_at).length };
}

/** For the header bell when nobody is signed in. */
export async function guestUnreadCount(): Promise<number | null> {
  const admin = createAdminClient();
  const bookings = await guestBookingsInBrowser(admin);
  if (!bookings.length) return null;
  const notes = await guestNotifications(admin, bookings);
  return notes.filter((n) => !n.read_at).length;
}
