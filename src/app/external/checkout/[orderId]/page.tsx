import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { DemoCheckoutForm } from "./demo-checkout-form";
import { CheckoutDates, nearestPlaceLabel } from "../checkout-dates";
import { CheckoutSummary } from "../checkout-summary";
import { Notice, PageShell, btnPrimary, cardCls } from "@/components/ui";
import { requireUser } from "@/lib/auth/session";
import { getNow } from "@/lib/clock";
import { formatCents } from "@/lib/money";
import { radiusParam } from "@/lib/radius";
import { utcToZonedLocal } from "@/lib/time";
import { createAdminClient, createClient } from "@/lib/supabase/server";
import { SAMPLE_CONTACT_NAME, SAMPLE_CONTACT_PHONE } from "@/lib/sample-contact";
import { accountCheckoutDefaults } from "@/server/booking/checkout-profile";
import { isOwnFleet } from "@/server/booking/external-trip";
import type { VehicleListing } from "@/server/search/types";

export const metadata: Metadata = { title: "Checkout" };

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export default async function ExternalCheckoutPage({ params, searchParams }: { params: Promise<{ orderId: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { orderId } = await params;
  const raw = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(orderId)) notFound();
  const user = await requireUser(`/external/checkout/${orderId}`);
  const db = await createClient();
  const { data: order } = await db.from("external_demo_orders").select("*").eq("id", orderId).eq("customer_id", user.id).maybeSingle();
  if (!order) notFound();
  if (order.state === "confirmed") redirect(`/external/confirmation/${order.id}`);
  const listing = order.listing_snapshot as unknown as VehicleListing;
  const own = isOwnFleet(order);
  const expired = new Date(order.expires_at).getTime() <= getNow().getTime();
  const account = await accountCheckoutDefaults(createAdminClient(), user);
  // New dates re-quote this listing for the same search: its text when known, else the nearest known place.
  const offer = {
    providerKey: order.provider_key,
    listingId: order.provider_listing_id,
    location: one(raw.location) || nearestPlaceLabel({ lat: order.search_lat, lng: order.search_lng }),
    radius: one(raw.radius) || radiusParam(order.search_radius_miles),
  };
  const pickupAt = new Date(order.pickup_at);
  const returnAt = new Date(order.return_at);
  const freshHref = `/external/checkout/new?${new URLSearchParams({ ...offer, pickup: utcToZonedLocal(pickupAt, listing.timeZone), return: utcToZonedLocal(returnAt, listing.timeZone) })}`;
  return (
    <PageShell title="Checkout" intro={own ? "Confirm the driver and pay with the card on file." : `Review this ${order.provider_name} offer and simulate a Carrus checkout.`}>
      {!own && (
        <Notice tone="warning" title="This does not reserve the provider's vehicle">
          Carrus will not contact {order.provider_name} to create a booking or take a payment. For a real rental, use the <a href={order.source_url} target="_blank" rel="noopener noreferrer" className="font-bold underline">original listing</a>.
        </Notice>
      )}
      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_380px]">
        <div className="min-w-0 space-y-6">
        <CheckoutDates offer={offer} pickupAt={pickupAt} returnAt={returnAt} timeZone={listing.timeZone} cal={one(raw.cal)} monthPath={`/external/checkout/${order.id}`} />
        <section className={`${cardCls} p-5 sm:p-6`}>
          {expired ? (
            <div className="space-y-3" data-testid="quote-expired">
              <Notice tone="error">This price quote has expired. Nothing was charged.</Notice>
              {pickupAt > getNow()
                ? <a href={freshHref} className={btnPrimary}>Get a fresh price for these dates</a>
                : <p className="text-sm text-gray-600">These dates have passed. Choose new dates above.</p>}
            </div>
          ) : (
            <DemoCheckoutForm
              key={order.id}
              orderId={order.id}
              ownFleet={own}
              amountLabel={formatCents(order.total_cents)}
              docsOnFile={account.onFile}
              fromAccount={Boolean(account.contactName || account.contactPhone)}
              initial={{ fieldErrors: {}, values: { contactName: account.contactName || SAMPLE_CONTACT_NAME, contactPhone: account.contactPhone || SAMPLE_CONTACT_PHONE, cardExpiry: "", cardZip: "", payWith: "saved" } }}
            />
          )}
        </section>
        </div>
        <CheckoutSummary listing={listing} pickupAt={order.pickup_at} returnAt={order.return_at} ownFleet={own} sourceUrl={order.source_url} />
      </div>
      <p className="mt-5"><Link href={`/search?${new URLSearchParams({ location: offer.location, pickup: utcToZonedLocal(pickupAt, listing.timeZone), return: utcToZonedLocal(returnAt, listing.timeZone), radius: offer.radius })}`} className="font-medium text-gray-900 underline underline-offset-4">Back to search</Link></p>
    </PageShell>
  );
}
