import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CancelReservation, CancelResult, cancelPanelOpen } from "@/components/cancel-reservation";
import { InspectionRecord } from "@/components/inspection-record";
import { PriceBreakdownView } from "@/components/price";
import { ReturnSummary } from "@/components/return-summary";
import { ListingThumb } from "@/components/admin-ui";
import { TripSummary } from "@/components/trip-summary";
import { Badge, PageShell, StateBadge, cardCls, linkCls } from "@/components/ui";
import { requireRole } from "@/lib/auth/session";
import { getNow } from "@/lib/clock";
import { formatCents } from "@/lib/money";
import { createAdminClient, createClient } from "@/lib/supabase/server";
import { formatDateTime } from "@/lib/time";
import { previewCancellation } from "@/server/booking/cancellation";
import type { VehicleSnapshot } from "@/server/booking/service";
import { getDisputes, hasOpenDispute } from "@/server/disputes/service";
import { getCharges, getInspections } from "@/server/inspections/service";
import type { PriceBreakdown } from "@/server/pricing/pricing";

export const metadata: Metadata = { title: "Reservation" };

const KIND_LABEL: Record<string, string> = { fuel: "Fuel fee", cleaning: "Cleaning fee" };

/** One reservation, everything about it, for an administrator. */
export default async function AdminReservationPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ cancel?: string }> }) {
  const { id } = await params;
  const { cancel } = await searchParams;
  await requireRole("admin", `/admin/reservations/${id}`);
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const db = await createClient();
  const { data: b } = await db.from("bookings").select("*, partner:partners (id, display_name, kind, verification_status)").eq("id", id).maybeSingle();
  if (!b) notFound();
  const admin = createAdminClient();
  const [inspections, charges, disputes, { data: payments }, customer] = await Promise.all([
    getInspections(db, admin, b.id),
    getCharges(db, b.id),
    getDisputes(db, b.id),
    db.from("payments").select("id, amount_cents, state, detail, created_at").eq("booking_id", b.id).order("created_at"),
    admin.auth.admin.getUserById(b.customer_id),
  ]);
  const v = b.vehicle_snapshot as unknown as VehicleSnapshot;
  const tz = v.timeZone;
  const partner = b.partner as unknown as { id: string; display_name: string; kind: string; verification_status: string } | null;
  const price = b.price_snapshot as unknown as PriceBreakdown;
  const preview = previewCancellation(b, "admin", getNow());

  return (
    <PageShell wide title={`Reservation ${b.reference}`} eyebrow={`${v.year} ${v.make} ${v.model} · ${partner?.display_name ?? "Partner"}`}>
      <p className="mb-4 text-sm"><Link href="/admin/reservations" className={linkCls}>All reservations</Link></p>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px] xl:grid-cols-[minmax(0,1fr)_400px] 2xl:grid-cols-[minmax(0,1fr)_460px]">
        <div className="min-w-0 space-y-5">
          <CancelResult result={cancel} />
          <section className={`${cardCls} space-y-2 p-5 text-sm text-gray-700`} aria-labelledby="status-heading">
            <h2 id="status-heading" className="text-xl text-gray-900">Status</h2>
            <p className="flex flex-wrap items-center gap-2">
              <StateBadge state={hasOpenDispute(disputes) ? "under_review" : b.state} />
              {b.state === "cancelled" && b.refund_cents !== null && <span>Refunded {formatCents(b.refund_cents ?? 0)}{b.cancellation_fee_cents ? `, kept ${formatCents(b.cancellation_fee_cents)}` : ""}</span>}
            </p>
            <p>Booked {formatDateTime(b.created_at, tz)}{b.partner_approved_at ? ` · approved by the partner ${formatDateTime(b.partner_approved_at, tz)}` : ""}</p>
            {b.ready_at && <p>Marked ready for pickup {formatDateTime(b.ready_at, tz)}</p>}
            {b.returned_at && <p>Returned {formatDateTime(b.returned_at, tz)}</p>}
            {b.cancelled_at && <p>Cancelled {formatDateTime(b.cancelled_at, tz)}{b.cancellation_reason ? `: ${b.cancellation_reason}` : ""}</p>}
          </section>

          {disputes.length > 0 && (
            <section className={`${cardCls} p-5 text-sm text-gray-700`} aria-labelledby="disputes-heading">
              <h2 id="disputes-heading" className="mb-3 text-xl text-gray-900">Disputes</h2>
              <ul className="space-y-2">
                {disputes.map((d) => (
                  <li key={d.id} className="flex flex-wrap items-center justify-between gap-2">
                    <span>
                      <Link href={`/admin/disputes/${d.id}`} className={linkCls}>#{d.reference}</Link> · {KIND_LABEL[d.chargeKind]} {formatCents(d.amountCents)}
                    </span>
                    {d.status === "under_review" ? <Badge tone="amber">Under review</Badge> : <Badge tone="green">{d.decision === "reverse" ? "Reversed" : "Kept"}</Badge>}
                  </li>
                ))}
              </ul>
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

          <section className={`${cardCls} p-5 text-sm text-gray-700`} aria-labelledby="payments-heading">
            <h2 id="payments-heading" className="mb-3 text-xl text-gray-900">Payments (simulated)</h2>
            {payments?.length ? (
              <ul className="divide-y divide-gray-100">
                {payments.map((p) => (
                  <li key={p.id} className="flex flex-wrap justify-between gap-2 py-2">
                    <span>
                      <span className="font-medium text-gray-900">{p.state === "refunded" ? "Refund" : p.state === "failed" ? "Failed charge" : "Charge"}</span>
                      {p.detail ? ` · ${p.detail}` : ""}
                    </span>
                    <span className="tabular-nums">{p.state === "refunded" ? "−" : ""}{formatCents(p.amount_cents)} · {formatDateTime(p.created_at, tz)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p>No payment rows for this reservation.</p>
            )}
          </section>

          <CancelReservation as="admin" bookingId={b.id} back={`/admin/reservations/${b.id}`} preview={preview} timeZone={tz} open={cancelPanelOpen(cancel)} />
        </div>

        <aside className="min-w-0 space-y-5 lg:sticky lg:top-28 lg:h-fit">
          <div className={`${cardCls} p-5`}>
            <TripSummary compact vehicle={v} pickupAt={b.pickup_at} returnAt={b.return_at} photo={<ListingThumb photo={v.photoUrl ?? null} vehicle={{ make: v.make, model: v.model, year: v.year, color: v.color, type: v.vehicleType }} className="aspect-[3/2] w-full rounded-xl" sizes="(min-width: 1024px) 28rem, 100vw" withCredit />} />
          </div>
          <dl className={`${cardCls} space-y-1 p-5 text-[0.95rem] text-gray-600`}>
            <div><dt className="inline text-gray-500">Customer: </dt><dd className="inline break-words text-gray-900">{b.contact_name || "Not given"}</dd></div>
            {customer.data.user?.email && <div><dt className="inline text-gray-500">Email: </dt><dd className="inline break-words text-gray-900">{customer.data.user.email}</dd></div>}
            {b.contact_phone && <div><dt className="inline text-gray-500">Phone: </dt><dd className="inline text-gray-900">{b.contact_phone}</dd></div>}
            <div>
              <dt className="inline text-gray-500">Partner: </dt>
              <dd className="inline">{partner ? <Link href={`/admin/reservations?partner=${partner.id}`} className={linkCls}>{partner.display_name}</Link> : "—"}</dd>
            </div>
          </dl>
          {price?.totalCents !== undefined && (
            <div className={`${cardCls} p-5`}>
              <PriceBreakdownView price={price} />
            </div>
          )}
        </aside>
      </div>
    </PageShell>
  );
}
