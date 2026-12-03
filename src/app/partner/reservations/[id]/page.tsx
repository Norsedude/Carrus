import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PrepareVehicleForm } from "@/components/inspection-forms";
import { InspectionRecord } from "@/components/inspection-record";
import { ReturnSummary } from "@/components/return-summary";
import { PriceBreakdownView } from "@/components/price";
import { TripSummary } from "@/components/trip-summary";
import { respondToRequestAction } from "@/app/actions/requests";
import { CancelReservation, CancelResult, cancelPanelOpen } from "@/components/cancel-reservation";
import { getNow } from "@/lib/clock";
import { formatCents } from "@/lib/money";
import { previewCancellation } from "@/server/booking/cancellation";
import { Notice, PageShell, StateBadge, btnPrimary, btnSecondary, cardCls, inputCls, linkCls } from "@/components/ui";
import { requireVerifiedPartner } from "@/lib/auth/partner";
import { createAdminClient } from "@/lib/supabase/server";
import { formatDateTime } from "@/lib/time";
import { getCharges, getInspections } from "@/server/inspections/service";
import { getDisputes, hasOpenDispute } from "@/server/disputes/service";
import type { VehicleSnapshot } from "@/server/booking/service";
import type { PriceBreakdown } from "@/server/pricing/pricing";
import { expirePendingRequests } from "@/server/booking/requests";
import { loadPaperwork } from "@/server/booking/pickup-prep";
import { BookingChat } from "@/components/booking-chat";
import { chatOpen, getMessages } from "@/server/messages/service";
import { DOCUMENT_KINDS, DOCUMENT_LABELS } from "@/lib/pickup-tasks";

const RESULTS: Record<string, { tone: "success" | "warning" | "error"; text: string }> = {
  confirmed: { tone: "success", text: "Request approved. The customer has been notified." },
  declined: { tone: "success", text: "Request declined. The customer was notified and refunded." },
  expired: { tone: "warning", text: "This request had already expired, so it could not be approved." },
  error: { tone: "error", text: "That did not work. Refresh and try again." },
};

export const metadata: Metadata = { title: "Reservation" };

export default async function PartnerReservationPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ result?: string; cancel?: string; returned?: string }> }) {
  const { id } = await params;
  const { result, cancel, returned } = await searchParams;
  await expirePendingRequests();
  const { partner, db } = await requireVerifiedPartner(`/partner/reservations/${id}`);
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { data: b } = await db.from("bookings").select("*").eq("id", id).eq("partner_id", partner.id).maybeSingle();
  if (!b) notFound();
  const vehicle = b.vehicle_snapshot as unknown as VehicleSnapshot;
  const admin = createAdminClient();
  const [inspections, paperwork, charges, disputes, chat] = await Promise.all([getInspections(db, admin, b.id), loadPaperwork(admin, b), getCharges(db, b.id), getDisputes(db, b.id), getMessages(db, b.id)]);
  const pickupRecord = inspections.find((i) => i.stage === "pickup");
  const returnRecord = inspections.find((i) => i.stage === "return");

  return (
    <PageShell title={`Reservation ${b.reference}`}>
      <p className="mb-4 text-sm">
        <Link href="/partner" className={linkCls}>Back to the partner dashboard</Link>
      </p>
      <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
        <div className="space-y-4">
          <div className={`${cardCls} space-y-4 p-5`}>
            <p className="flex items-center gap-2 text-sm text-gray-700">
              Status: <StateBadge state={hasOpenDispute(disputes) ? "under_review" : b.state} />
            </p>
            <TripSummary vehicle={vehicle} pickupAt={b.pickup_at} returnAt={b.return_at} />
            <p className="text-sm text-gray-700">
              Driver contact: <span className="font-medium text-gray-900">{b.contact_name || "Not provided"}</span>
              {b.contact_phone ? ` · ${b.contact_phone}` : ""}
            </p>
          </div>
          <section className={`${cardCls} p-5`} aria-labelledby="paperwork-heading" data-testid="renter-paperwork">
            <h2 id="paperwork-heading" className="text-xl">Renter paperwork</h2>
            <ul className="mt-3 divide-y hairline text-sm">
              <li className="flex flex-wrap items-center justify-between gap-2 py-2.5" data-testid="paperwork-agreement">
                <span className="font-medium text-gray-900">Rental agreement</span>
                {paperwork.agreement ? (
                  <span className="text-emerald-700">Signed by {paperwork.agreement.signerName} · {formatDateTime(paperwork.agreement.signedAt, vehicle.timeZone)}</span>
                ) : (
                  <span className="text-gray-500">Not signed yet</span>
                )}
              </li>
              {DOCUMENT_KINDS.map((kind) => {
                const d = paperwork.documents.find((x) => x.kind === kind);
                return (
                  <li key={kind} className="flex flex-wrap items-center justify-between gap-2 py-2.5" data-testid={`paperwork-${kind}`}>
                    <span className="font-medium text-gray-900">{DOCUMENT_LABELS[kind]}</span>
                    {d ? (
                      <span className="text-emerald-700">
                        {d.source === "profile" ? "On the renter's profile since" : "Uploaded"} {formatDateTime(d.uploadedAt, vehicle.timeZone)}
                        {d.url && <> · <a href={d.url} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">View</a></>}
                      </span>
                    ) : (
                      <span className="text-gray-500">Not uploaded yet</span>
                    )}
                  </li>
                );
              })}
            </ul>
            <p className="mt-3 text-xs text-gray-500">Check the license at pickup matches the uploaded one. Links expire after ten minutes; reload to get new ones.</p>
          </section>
          <CancelResult result={cancel} />
          {b.state === "cancelled" && (
            <Notice tone="warning" title="Cancelled">
              By the {b.cancelled_by}{b.cancellation_reason ? `: ${b.cancellation_reason}` : "."} Customer refund {formatCents(b.refund_cents ?? 0)}
              {b.cancellation_fee_cents ? `, late-cancellation fee kept ${formatCents(b.cancellation_fee_cents)}` : ""}.
            </Notice>
          )}
          {result && RESULTS[result] && <Notice tone={RESULTS[result].tone}><span data-testid="respond-result">{RESULTS[result].text}</span></Notice>}
          {b.state === "pending_partner" && (
            <section className={`${cardCls} space-y-4 p-5`} aria-labelledby="respond-heading">
              <h2 id="respond-heading" className="text-xl">Respond to this request</h2>
              <p className="text-sm text-gray-600">
                Answer by {b.respond_by ? formatDateTime(b.respond_by, vehicle.timeZone) : "the deadline"}. If you do not answer, the request expires and the customer is refunded.
              </p>
              <div className="flex flex-wrap items-start gap-3">
                <form action={respondToRequestAction}>
                  <input type="hidden" name="bookingId" value={b.id} />
                  <input type="hidden" name="decision" value="approve" />
                  <button type="submit" className={btnPrimary}>Approve request</button>
                </form>
                <form action={respondToRequestAction} className="flex min-w-64 flex-1 flex-wrap gap-2">
                  <input type="hidden" name="bookingId" value={b.id} />
                  <input type="hidden" name="decision" value="decline" />
                  <label htmlFor="decline-reason" className="sr-only">Reason (optional)</label>
                  <input id="decline-reason" name="reason" maxLength={300} placeholder="Reason (optional)" className={`${inputCls} flex-1`} />
                  <button type="submit" className={btnSecondary}>Decline</button>
                </form>
              </div>
            </section>
          )}
          {b.state === "declined" && b.decline_reason && <Notice tone="info">Declined: {b.decline_reason}</Notice>}
          {b.state === "confirmed" && (
            <details className={`${cardCls} p-5`}>
              <summary className="cursor-pointer text-base font-semibold text-brand">Prepare vehicle</summary>
              <div className="mt-3">
                <PrepareVehicleForm bookingId={b.id} />
              </div>
            </details>
          )}
          {b.ready_at && (
            <Notice tone="success" title="Ready for pickup">
              Marked ready on {formatDateTime(b.ready_at, vehicle.timeZone)}.
              {b.state === "ready_for_pickup" && " The customer completes the pickup condition check when they collect the vehicle."}
            </Notice>
          )}
          {returned === "1" && b.state === "completed" && (
            <Notice tone="success">
              <span data-testid="return-result">Return inspection saved. {charges.length > 0 ? "Fees were applied and the customer was notified." : "No additional charges. The customer was notified."}</span>
            </Notice>
          )}
          {b.state === "active" && (
            <section className={`${cardCls} space-y-3 p-5`} aria-labelledby="return-heading">
              <h2 id="return-heading" className="text-xl">Vehicle returned?</h2>
              <p className="text-sm text-gray-600">Record its condition with three photos. Fuel and cleaning fees are worked out from the customer&apos;s pickup record.</p>
              <Link href={`/partner/reservations/${b.id}/return`} className={btnPrimary}>Start return inspection</Link>
            </section>
          )}
          {b.state === "completed" && returnRecord && (
            <ReturnSummary
              rentalTotalCents={b.total_cents}
              returnedAt={b.returned_at}
              charges={charges}
              pickup={pickupRecord}
              returned={returnRecord}
              timeZone={vehicle.timeZone}
              audience="partner"
              disputes={disputes}
            />
          )}
          {inspections.map((inspection) => (
            <InspectionRecord key={inspection.stage} inspection={inspection} timeZone={vehicle.timeZone} />
          ))}
          <BookingChat bookingId={b.id} viewer="partner" otherName={b.contact_name?.split(" ")[0] || "the renter"} messages={chat} open={chatOpen(b, new Date())} timeZone={vehicle.timeZone} />
          {b.state !== "pending_partner" && (
            <CancelReservation as="partner" bookingId={b.id} back={`/partner/reservations/${b.id}`} preview={previewCancellation(b, "partner", getNow())} timeZone={vehicle.timeZone} open={cancelPanelOpen(cancel)} />
          )}
        </div>
        <aside className={`${cardCls} h-fit p-5`}>
          <PriceBreakdownView price={b.price_snapshot as unknown as PriceBreakdown} heading="Price charged to the customer" />
        </aside>
      </div>
    </PageShell>
  );
}
