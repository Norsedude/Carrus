import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Notice, PageShell, cardCls } from "@/components/ui";
import { externalCheckoutHref } from "@/components/vehicle-card";
import { getNow } from "@/lib/clock";
import { formatCents } from "@/lib/money";
import { DAY_MS, utcToZonedLocal } from "@/lib/time";
import { DEMO } from "@/server/search/providers/demo-external";
import { PUBLIC_DEMO_CATALOG, PUBLIC_DEMO_KEY, publicDemoEnabled } from "@/server/search/providers/public-demo";

export const metadata: Metadata = { title: "Demo source listing" };

const TZ = "America/Los_Angeles";
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export default async function DemoSourcePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { id } = await params;
  const publicCar = publicDemoEnabled() ? PUBLIC_DEMO_CATALOG.find((item) => item.id === id) : undefined;
  if (publicCar) {
    // Carrus Fleet cars have no separate listing page: they are booked like any
    // other listing. With trip details go straight to checkout; otherwise search
    // for this model with the usual default dates.
    const raw = await searchParams;
    const trip = { location: one(raw.location), pickup: one(raw.pickup), ret: one(raw.return) };
    if (trip.location && trip.pickup && trip.ret) {
      redirect(externalCheckoutHref({ providerKey: PUBLIC_DEMO_KEY, providerListingId: publicCar.id }, { ...trip, radius: Number(one(raw.radius)) || undefined }));
    }
    const day = (n: number) => utcToZonedLocal(new Date(getNow().getTime() + n * DAY_MS), TZ).slice(0, 10);
    redirect(`/search?${new URLSearchParams({ location: "San Jose, CA", pickup: `${day(1)}T10:00`, return: `${day(5)}T10:00`, make: publicCar.make, model: publicCar.model, radius: "any" })}`);
  }
  if (process.env.PROVIDER_MODE !== "native+demo") notFound();
  const vehicle = DEMO.find((item) => item.id === id);
  if (!vehicle) notFound();
  return (
    <PageShell title="Fictional source listing" intro="A local test page for Carrus external demo checkout." narrow>
      <div className="space-y-5">
        <Notice tone="warning" title="No car is available here">
          This is a Carrus-owned fixture, not an outside rental company. The listing, price, and checkout are fictional. Do not use this page to make travel plans.
        </Notice>
        <section className={`${cardCls} space-y-3 p-5`}>
          <h2 className="text-2xl font-bold">{vehicle.year} {vehicle.make} {vehicle.model} or similar</h2>
          <p>{vehicle.type} · {vehicle.seats} seats · automatic transmission</p>
          <p>Near San José Mineta International Airport</p>
          <p>{formatCents(vehicle.dailyCents)}/day plus fictional taxes and fees. The Carrus search result calculates the example trip total.</p>
          <p>Listing ID: {vehicle.id}</p>
        </section>
        <section id="terms" className={`${cardCls} p-5`}>
          <h2 className="text-lg font-bold">Fictional terms</h2>
          <p className="mt-2 text-sm">This source has no inventory, booking service, or payment service. The Carrus demo confirmation is not a reservation.</p>
        </section>
      </div>
    </PageShell>
  );
}
