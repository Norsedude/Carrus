import type { Metadata } from "next";
import Link from "next/link";
import { VehicleForm } from "@/components/listing-editor";
import { ListingSteps } from "@/components/partner-guide";
import { PageShell, linkCls } from "@/components/ui";
import { requireVerifiedPartner } from "@/lib/auth/partner";
import { KNOWN_LOCATIONS } from "@/server/search/location";
import { VEHICLE_TYPES } from "@/server/search/types";
import { hostProfile } from "@/server/vehicles/host-profile";

export const metadata: Metadata = { title: "Add a vehicle" };

export default async function NewVehiclePage() {
  const { partner, db } = await requireVerifiedPartner("/partner/vehicles/new");
  const host = await hostProfile(db, partner);
  return (
    <PageShell wide title={host.liveListings === 0 ? "List your first car" : "Add a vehicle"} intro="Describe one specific vehicle. Renters book exactly this car, and it becomes public once a Carrus administrator approves it.">
      <div className="mx-auto max-w-5xl space-y-8">
        <section aria-labelledby="how-heading" className="space-y-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="how-heading" className="text-2xl text-gray-900">How listing works</h2>
            <Link href="/partner#handbook" className={`${linkCls} text-sm`}>Fees, checks and disputes explained</Link>
          </div>
          <ListingSteps />
        </section>
        <VehicleForm
          host={host}
          initial={{ transmission: "Automatic", fuelType: "gas" }}
          locations={KNOWN_LOCATIONS.map((l) => ({ value: l.id, label: l.label }))}
          types={[...VEHICLE_TYPES]}
        />
      </div>
    </PageShell>
  );
}
