import type { Metadata } from "next";
import Link from "next/link";
import { AdminTable, FilterChips, SearchBox, tdCls } from "@/components/admin-ui";
import { Badge, PageShell, StateBadge, linkCls } from "@/components/ui";
import { requireRole } from "@/lib/auth/session";
import { formatCents } from "@/lib/money";
import { createClient } from "@/lib/supabase/server";
import { formatDateTime } from "@/lib/time";
import type { VehicleSnapshot } from "@/server/booking/service";

export const metadata: Metadata = { title: "Reservations" };

const TZ = "America/Los_Angeles";
const UUID = /^[0-9a-f-]{36}$/i;
const STATES = [
  { value: "", label: "All" },
  { value: "pending_partner", label: "Requests" },
  { value: "confirmed", label: "Confirmed" },
  { value: "ready_for_pickup", label: "Ready for pickup" },
  { value: "active", label: "On the road" },
  { value: "completed", label: "Completed" },
  { value: "cancelled", label: "Cancelled" },
  { value: "declined", label: "Declined" },
  { value: "expired", label: "Expired" },
];

type Row = {
  id: string;
  reference: string;
  state: string;
  pickup_at: string;
  return_at: string;
  total_cents: number;
  contact_name: string;
  created_at: string;
  vehicle_snapshot: VehicleSnapshot;
  partner: { id: string; display_name: string } | null;
  disputes: { status: string }[] | null;
};

/** Every reservation on Carrus, newest first, for oversight and support. */
export default async function AdminReservationsPage({ searchParams }: { searchParams: Promise<{ state?: string; partner?: string; q?: string }> }) {
  await requireRole("admin", "/admin/reservations");
  const { state = "", partner = "", q = "" } = await searchParams;
  const filter = STATES.some((s) => s.value === state) ? state : "";
  const partnerId = UUID.test(partner) ? partner : "";
  const db = await createClient();
  let query = db
    .from("bookings")
    .select("id, reference, state, pickup_at, return_at, total_cents, contact_name, created_at, vehicle_snapshot, partner:partners (id, display_name), disputes (status)")
    .order("created_at", { ascending: false })
    .limit(300);
  if (filter) query = query.eq("state", filter);
  if (partnerId) query = query.eq("partner_id", partnerId);
  if (q) {
    const term = q.replace(/[%_,()]/g, " ");
    query = query.or(`reference.ilike.%${term}%,contact_name.ilike.%${term}%`);
  }
  const [{ data: rows }, { data: all }] = await Promise.all([query, db.from("bookings").select("state")]);
  const tally = (s: string) => (all ?? []).filter((b) => !s || b.state === s).length;
  const list = (rows ?? []) as unknown as Row[];

  return (
    <PageShell wide title="Reservations" intro="Every Carrus reservation across all partners. Open one to see its price, inspections, fees, payments and disputes, or to cancel it with a full refund.">
      <div className="space-y-6">
        {partnerId && list[0]?.partner && (
          <p className="text-sm text-gray-700">
            Showing reservations with <span className="font-medium text-gray-900">{list[0].partner.display_name}</span>. <Link href="/admin/reservations" className={linkCls}>Show all partners</Link>
          </p>
        )}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <FilterChips base="/admin/reservations" param="state" current={filter} keep={{ partner: partnerId, q }} options={STATES.map((s) => ({ ...s, count: partnerId ? undefined : tally(s.value) }))} />
          <SearchBox base="/admin/reservations" q={q} placeholder="Reference or customer name" keep={{ state: filter, partner: partnerId }} />
        </div>
        <AdminTable head={["Reservation", "Vehicle", "Customer", "Partner", "Pickup", "Return", "Total", "Status"]} empty={list.length === 0 && (q ? `No reservations match “${q}”.` : "No reservations here.")}>
          {list.map((b) => {
            const v = b.vehicle_snapshot;
            const tz = v?.timeZone ?? TZ;
            const disputed = (b.disputes ?? []).some((d) => d.status === "under_review");
            return (
              <tr key={b.id} data-testid="reservation-row" data-reference={b.reference}>
                <td className={tdCls}>
                  <Link href={`/admin/reservations/${b.id}`} className={linkCls}>{b.reference}</Link>
                  <p className="text-xs text-gray-600">Booked {formatDateTime(b.created_at, TZ)}</p>
                </td>
                <td className={tdCls}>{v ? `${v.year} ${v.make} ${v.model}` : "—"}</td>
                <td className={tdCls}>{b.contact_name || "—"}</td>
                <td className={tdCls}>
                  {b.partner ? <Link href={`/admin/reservations?partner=${b.partner.id}`} className={linkCls}>{b.partner.display_name}</Link> : "—"}
                </td>
                <td className={`${tdCls} whitespace-nowrap`}>{formatDateTime(b.pickup_at, tz)}</td>
                <td className={`${tdCls} whitespace-nowrap`}>{formatDateTime(b.return_at, tz)}</td>
                <td className={`${tdCls} whitespace-nowrap tabular-nums`}>{formatCents(b.total_cents)}</td>
                <td className={tdCls}>
                  <StateBadge state={b.state} />
                  {disputed && <p className="mt-1"><Badge tone="amber">Dispute open</Badge></p>}
                </td>
              </tr>
            );
          })}
        </AdminTable>
      </div>
    </PageShell>
  );
}
