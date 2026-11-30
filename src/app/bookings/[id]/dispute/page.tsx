import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { DisputeForm } from "@/components/dispute-forms";
import { InspectionRecord } from "@/components/inspection-record";
import { Notice, PageShell, cardCls, linkCls } from "@/components/ui";
import { getSessionUser } from "@/lib/auth/session";
import { getNow } from "@/lib/clock";
import { formatCents } from "@/lib/money";
import { createAdminClient } from "@/lib/supabase/server";
import { getCustomerAccess } from "@/server/booking/access";
import type { VehicleSnapshot } from "@/server/booking/service";
import { DISPUTE_MESSAGES, disputeWindowOpen } from "@/server/disputes/rules";
import { getDisputes } from "@/server/disputes/service";
import { getCharges, getInspections } from "@/server/inspections/service";

export const metadata: Metadata = { title: "Dispute a charge" };

const KIND_LABEL: Record<string, string> = { fuel: "Fuel fee", cleaning: "Cleaning fee" };

/** TC-DS01, TC-DS03, TC-DS04. The booking's customer, signed in or the guest who booked in this browser. */
export default async function DisputePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const access = await getCustomerAccess(id);
  if (!access) {
    if (!(await getSessionUser())) redirect(`/login?next=${encodeURIComponent(`/bookings/${id}/dispute`)}`);
    notFound();
  }
  const b = access.booking;
  if (b.state !== "completed") redirect(access.home);
  const v = b.vehicle_snapshot as unknown as VehicleSnapshot;
  // Access was checked above; the privileged client reads this booking's records.
  const admin = createAdminClient();
  const [charges, disputes, inspections] = await Promise.all([getCharges(admin, b.id), getDisputes(admin, b.id), getInspections(admin, admin, b.id)]);
  const fees = charges
    .filter((c) => c.status === "charged" && !disputes.some((d) => d.chargeKind === c.kind))
    .map((c) => ({ kind: c.kind, label: `${KIND_LABEL[c.kind]} ${formatCents(c.amountCents)}` }));
  const open = disputeWindowOpen(b.returned_at, getNow());

  return (
    <PageShell title="Dispute a charge" eyebrow={`Reservation ${b.reference} · ${v.year} ${v.make} ${v.model}`}>
      <p className="mb-4 text-sm"><Link href={access.home} className={linkCls}>Back to the trip</Link></p>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="min-w-0 space-y-5">
          <div className={`${cardCls} p-5`}>
            {!open ? (
              <Notice tone="warning">{DISPUTE_MESSAGES.windowEnded}. No dispute can be created.</Notice>
            ) : fees.length === 0 ? (
              <Notice tone="info">There is no charge left to dispute on this reservation.</Notice>
            ) : (
              <>
                <p className="mb-4 text-sm text-gray-700">
                  The fee is put on hold while a Carrus administrator compares the pickup and return records. You will be
                  notified of the decision.
                </p>
                <DisputeForm bookingId={b.id} fees={fees} />
              </>
            )}
          </div>
        </div>
        <aside className="h-fit space-y-4">
          {inspections.map((inspection) => (
            <InspectionRecord key={inspection.stage} inspection={inspection} timeZone={v.timeZone} />
          ))}
        </aside>
      </div>
    </PageShell>
  );
}
