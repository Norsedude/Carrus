import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { DemoCheckoutForm } from "../[orderId]/demo-checkout-form";
import { CheckoutSummary } from "../checkout-summary";
import { Notice, PageShell, cardCls } from "@/components/ui";
import { getSessionUser } from "@/lib/auth/session";
import { getNow } from "@/lib/clock";
import { formatCents } from "@/lib/money";
import { SAMPLE_CONTACT_NAME, SAMPLE_CONTACT_PHONE, sampleGuestEmail } from "@/lib/sample-contact";
import { freshExternalListing } from "@/server/booking/external-demo";
import { isOwnFleet } from "@/server/booking/external-trip";
import { ensureLocation } from "@/server/search/geocode";
import { validateSearch, type RawParams } from "@/server/search/validator";

export const metadata: Metadata = { title: "Checkout" };

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

/** Guest checkout for an external-source offer: no account, just an email. */
export default async function GuestExternalCheckoutPage({ searchParams }: { searchParams: Promise<RawParams> }) {
  const raw = await searchParams;
  const offer = {
    providerKey: one(raw.providerKey),
    listingId: one(raw.listingId),
    location: one(raw.location),
    pickup: one(raw.pickup),
    return: one(raw.return),
    radius: one(raw.radius) || "25",
  };
  const searchUrl = `/search?${new URLSearchParams({ location: offer.location, pickup: offer.pickup, return: offer.return, radius: offer.radius })}`;
  await ensureLocation(offer.location);
  const validated = validateSearch({ location: offer.location, pickup: offer.pickup, return: offer.return, radius: offer.radius }, getNow());
  if (!validated.ok || !offer.providerKey || !offer.listingId) redirect(searchUrl);
  const { criteria } = validated;
  const listing = await freshExternalListing(offer.providerKey, offer.listingId, {
    pickupAt: criteria.pickupAt,
    returnAt: criteria.returnAt,
    coordinates: criteria.coordinates,
    radiusMiles: criteria.radiusMiles,
    timeZone: criteria.timeZone,
  }).catch(() => null);
  if (!listing || !listing.sourceUrl || !listing.price.complete) redirect(`${searchUrl}&external=unavailable`);
  const own = isOwnFleet({ provider_key: listing.providerKey });

  const user = await getSessionUser();
  return (
    <PageShell title="Checkout" intro={own ? "No account needed. Add your email and pay with the card on file." : "No account needed. Add your email and use a demo card."}>
      {!own && (
        <Notice tone="warning" title="This does not reserve a real car">
          Carrus will not contact {listing.providerName} to create a booking or take a payment.
        </Notice>
      )}
      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_380px]">
        <section className={`${cardCls} p-5 sm:p-6`}>
          <DemoCheckoutForm
            guest={offer}
            ownFleet={own}
            amountLabel={formatCents(listing.price.totalCents)}
            initial={{
              fieldErrors: {},
              values: {
                contactName: user?.displayName || SAMPLE_CONTACT_NAME,
                contactPhone: SAMPLE_CONTACT_PHONE,
                cardExpiry: "",
                cardZip: "",
                guestEmail: user?.email || sampleGuestEmail(),
                payWith: "saved",
              },
            }}
          />
        </section>
        <CheckoutSummary listing={listing} pickupAt={criteria.pickupAt} returnAt={criteria.returnAt} ownFleet={own} sourceUrl={listing.sourceUrl} />
      </div>
    </PageShell>
  );
}
