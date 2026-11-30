import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ReturnInspectionForm } from "@/components/inspection-forms";
import { InspectionRecord } from "@/components/inspection-record";
import { TripSummary } from "@/components/trip-summary";
import { Notice, PageShell, cardCls, linkCls } from "@/components/ui";
import { requireVerifiedPartner } from "@/lib/auth/partner";
import { createAdminClient } from "@/lib/supabase/server";
import type { VehicleSnapshot } from "@/server/booking/service";
import { getInspections } from "@/server/inspections/service";

export const metadata: Metadata = { title: "Return inspection" };

/** TC-RA01 to TC-RA04. Only the reservation's verified partner, and only while it is active. */
export default async function ReturnInspectionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { partner, db } = await requireVerifiedPartner(`/partner/reservations/${id}/return`);
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { data: b } = await db.from("bookings").select("*").eq("id", id).eq("partner_id", partner.id).maybeSingle();
  if (!b) notFound();
  // Not picked up yet, or already returned: the reservation page explains the current state.
  if (b.state !== "active") redirect(`/partner/reservations/${b.id}`);
  const vehicle = b.vehicle_snapshot as unknown as VehicleSnapshot;
  const pickup = (await getInspections(db, createAdminClient(), b.id)).find((i) => i.stage === "pickup");

  return (
    <PageShell
      title="Return inspection"
      intro="Record the vehicle's condition now that it is back. It is compared with the customer's pickup check, and fuel and cleaning fees are applied by the policy the customer saw before booking."
    >
      <p className="mb-4 text-sm"><Link href={`/partner/reservations/${b.id}`} className={linkCls}>Back to reservation {b.reference}</Link></p>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="min-w-0 space-y-5">
          {pickup ? (
            <div className={`${cardCls} p-5`}>
              <ReturnInspectionForm
                bookingId={b.id}
                pickup={{ exteriorDamage: pickup.exteriorDamage, fuelLevel: pickup.fuelLevel, cleanliness: pickup.cleanliness }}
              />
            </div>
          ) : (
            <Notice tone="warning" title="Pickup check missing">
              The customer&apos;s pickup condition check is missing, so the return cannot be compared. Contact Carrus support.
            </Notice>
          )}
          {pickup && <InspectionRecord inspection={pickup} timeZone={vehicle.timeZone} />}
        </div>
        <aside className={`${cardCls} h-fit p-5`}>
          <TripSummary vehicle={vehicle} pickupAt={b.pickup_at} returnAt={b.return_at} />
        </aside>
      </div>
    </PageShell>
  );
}
