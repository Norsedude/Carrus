import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { PickupCheckForm } from "@/components/inspection-forms";
import { TripSummary } from "@/components/trip-summary";
import { Notice, PageShell, btnPrimary, btnSecondary, cardCls, linkCls } from "@/components/ui";
import { getSessionUser } from "@/lib/auth/session";
import { DOCUMENT_LABELS } from "@/lib/pickup-tasks";
import { createAdminClient } from "@/lib/supabase/server";
import { getCustomerAccess } from "@/server/booking/access";
import { missingDriverDocuments } from "@/server/booking/pickup-prep";
import type { VehicleSnapshot } from "@/server/booking/service";

export const metadata: Metadata = { title: "Pickup condition check" };

/** TC-PC02 to TC-PC04. Only the booking's customer (or the guest who booked in this browser), and only while it is ready for pickup. */
export default async function PickupCheckPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const access = await getCustomerAccess(id);
  if (!access) {
    if (!(await getSessionUser())) redirect(`/login?next=${encodeURIComponent(`/trips/${id}/pickup-check`)}`);
    notFound();
  }
  const b = access.booking;
  // Not ready yet, or already checked: the trip page explains the current state.
  if (b.state !== "ready_for_pickup") redirect(access.home);
  // Driver documents are mandatory before the trip can start.
  const missing = await missingDriverDocuments(createAdminClient(), b);
  if (missing.length) {
    return (
      <PageShell title="Pickup condition check" narrow>
        <Notice tone="warning" title="Add your driver documents first">
          <p>Before you can pick up the car, upload your {missing.map((k) => DOCUMENT_LABELS[k].toLowerCase()).join(" and ")}. Your host checks them at pickup.</p>
          <p className="mt-3 flex flex-wrap gap-2">
            <Link href={`${access.home}#get-ready`} className={btnPrimary}>Upload for this trip</Link>
            {access.viewer === "customer" && <Link href="/account#documents" className={btnSecondary}>Save to my profile</Link>}
          </p>
        </Notice>
      </PageShell>
    );
  }

  return (
    <PageShell
      title="Pickup condition check"
      intro="Record the vehicle's condition before you drive away. This record protects you from being charged for damage or dirt that was already there."
    >
      <p className="mb-4 text-sm"><Link href={access.home} className={linkCls}>Back to reservation {b.reference}</Link></p>
      <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
        <div className={`${cardCls} p-5`}>
          <PickupCheckForm bookingId={b.id} />
        </div>
        <aside className={`${cardCls} h-fit p-5`}>
          <TripSummary vehicle={b.vehicle_snapshot as unknown as VehicleSnapshot} pickupAt={b.pickup_at} returnAt={b.return_at} />
        </aside>
      </div>
    </PageShell>
  );
}
