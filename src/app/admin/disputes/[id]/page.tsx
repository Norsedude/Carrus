import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ResolveDisputeForm } from "@/components/dispute-forms";
import { InspectionRecord } from "@/components/inspection-record";
import { ReturnSummary } from "@/components/return-summary";
import { ListingThumb } from "@/components/admin-ui";
import { TripSummary } from "@/components/trip-summary";
import { Notice, PageShell, StateBadge, cardCls, linkCls } from "@/components/ui";
import { requireRole } from "@/lib/auth/session";
import { formatCents } from "@/lib/money";
import { createAdminClient, createClient } from "@/lib/supabase/server";
import { formatDateTime } from "@/lib/time";
import type { VehicleSnapshot } from "@/server/booking/service";
import { getDisputes } from "@/server/disputes/service";
import { getCharges, getInspections } from "@/server/inspections/service";

export const metadata: Metadata = { title: "Review dispute" };

const KIND_LABEL: Record<string, string> = { fuel: "fuel fee", cleaning: "cleaning fee" };

/** TC-DS02: compare the pickup and return records and photos, then decide. */
export default async function DisputeReviewPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ resolved?: string }> }) {
  const { id } = await params;
  const { resolved } = await searchParams;
  await requireRole("admin", `/admin/disputes/${id}`);
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const db = await createClient();
  const { data: row } = await db.from("disputes").select("id, booking_id, decided_by").eq("id", id).maybeSingle();
  if (!row) notFound();
  const { data: b } = await db.from("bookings").select("*").eq("id", row.booking_id).maybeSingle();
  if (!b) notFound();
  const admin = createAdminClient();
  const [disputes, charges, inspections, decider, customer] = await Promise.all([
    getDisputes(db, b.id),
    getCharges(db, b.id),
    getInspections(db, admin, b.id),
    row.decided_by ? admin.auth.admin.getUserById(row.decided_by) : Promise.resolve(null),
    admin.auth.admin.getUserById(b.customer_id),
  ]);
  const customerEmail = customer.data.user?.email;
  const d = disputes.find((x) => x.id === id);
  if (!d) notFound();
  const v = b.vehicle_snapshot as unknown as VehicleSnapshot;
  const tz = v.timeZone;
  const chargeLabel = `${KIND_LABEL[d.chargeKind]} of ${formatCents(d.amountCents)}`;

  return (
    <PageShell wide title={`Dispute #${d.reference}`} eyebrow={`Reservation ${b.reference} · ${v.year} ${v.make} ${v.model}`}>
      <p className="mb-4 flex flex-wrap gap-x-5 gap-y-1 text-sm">
        <Link href="/admin/disputes" className={linkCls}>All disputes</Link>
        <Link href={`/admin/reservations/${b.id}`} className={linkCls}>Reservation {b.reference}</Link>
      </p>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px] xl:grid-cols-[minmax(0,1fr)_400px] 2xl:grid-cols-[minmax(0,1fr)_460px]">
        <div className="min-w-0 space-y-5">
          {resolved === "1" && d.status === "resolved" && <Notice tone="success">Decision saved. The customer and the partner were notified.</Notice>}
          <section className={`${cardCls} space-y-2 p-5 text-sm text-gray-700`} aria-labelledby="claim-heading">
            <h2 id="claim-heading" className="text-xl">The customer&apos;s claim</h2>
            <p>
              <span className="font-medium text-gray-900">Disputed:</span> the {chargeLabel}
            </p>
            <p><span className="font-medium text-gray-900">Reason:</span> {d.reason}</p>
            <p>Filed {formatDateTime(d.createdAt, tz)} by {b.contact_name || "the customer"}.</p>
            <p className="flex items-center gap-2">
              Status: <span data-testid="dispute-status">{d.status === "under_review" ? <StateBadge state="under_review" /> : <StateBadge state="resolved" />}</span>
            </p>
          </section>

          {d.status === "under_review" ? (
            <section className={`${cardCls} p-5`} aria-labelledby="decide-heading">
              <h2 id="decide-heading" className="mb-3 text-xl">Decision</h2>
              <ResolveDisputeForm disputeId={d.id} chargeLabel={chargeLabel} />
            </section>
          ) : (
            <section className={`${cardCls} space-y-1 p-5 text-sm text-gray-700`} aria-labelledby="decision-heading" data-testid="dispute-decision">
              <h2 id="decision-heading" className="text-xl">Decision</h2>
              <p className="font-medium text-gray-900">{d.decision === "reverse" ? "Charge reversed" : "Charge kept"}</p>
              <p>Reason: {d.decisionReason}</p>
              <p>
                By {decider?.data.user?.email ?? "an administrator"}
                {d.decidedAt ? ` on ${formatDateTime(d.decidedAt, tz)}` : ""}.
              </p>
            </section>
          )}

          {inspections.length > 0 && (
            <ReturnSummary
              rentalTotalCents={b.total_cents}
              returnedAt={b.returned_at}
              charges={charges}
              pickup={inspections.find((i) => i.stage === "pickup")}
              returned={inspections.find((i) => i.stage === "return")}
              timeZone={tz}
              audience="partner"
            />
          )}
          <div className="grid gap-5 2xl:grid-cols-2">
            {inspections.map((inspection) => (
              <InspectionRecord key={inspection.stage} inspection={inspection} timeZone={tz} />
            ))}
          </div>
        </div>
        <aside className={`${cardCls} h-fit min-w-0 p-5 lg:sticky lg:top-28`}>
          <TripSummary compact vehicle={v} pickupAt={b.pickup_at} returnAt={b.return_at} photo={<ListingThumb photo={v.photoUrl ?? null} vehicle={{ make: v.make, model: v.model, year: v.year, color: v.color, type: v.vehicleType }} className="aspect-[3/2] w-full rounded-xl" sizes="(min-width: 1024px) 28rem, 100vw" withCredit />} />
          <dl className="mt-5 space-y-1 border-t hairline pt-4 text-[0.95rem] text-gray-600">
            <div><dt className="inline text-gray-500">Customer: </dt><dd className="inline break-words text-gray-900">{b.contact_name || "Not given"}{customerEmail ? ` · ${customerEmail}` : ""}</dd></div>
            {b.contact_phone && <div><dt className="inline text-gray-500">Phone: </dt><dd className="inline text-gray-900">{b.contact_phone}</dd></div>}
            <div><dt className="inline text-gray-500">Rental total: </dt><dd className="inline text-gray-900">{formatCents(b.total_cents)}</dd></div>
          </dl>
        </aside>
      </div>
    </PageShell>
  );
}
