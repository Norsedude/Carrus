import { randomUUID } from "node:crypto";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { CheckoutForm } from "@/app/checkout/[quoteId]/checkout-form";
import { BookingDates } from "@/components/booking-dates";
import { PriceBreakdownView } from "@/components/price";
import { TripSummary } from "@/components/trip-summary";
import { PageShell, cardCls } from "@/components/ui";
import { getSessionUser } from "@/lib/auth/session";
import { formatCents } from "@/lib/money";
import { createAdminClient } from "@/lib/supabase/server";
import { SAMPLE_CONTACT_NAME, SAMPLE_CONTACT_PHONE, sampleGuestEmail } from "@/lib/sample-contact";
import { accountCheckoutDefaults } from "@/server/booking/checkout-profile";
import { getQuoteView } from "@/server/booking/service";

export const metadata: Metadata = { title: "Checkout" };

export default async function CheckoutPage({ params, searchParams }: { params: Promise<{ quoteId: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { quoteId } = await params;
  const cal = (await searchParams).cal;
  // No account needed: guests enter an email in the form below.
  const user = await getSessionUser();
  const view = await getQuoteView(createAdminClient(), quoteId, user?.id ?? null);
  if (!view) notFound();
  if (view.kind === "booked") redirect(`/bookings/${view.bookingId}/confirmation`);
  // Stale price or availability is explained on the review page.
  if (view.status !== "ok") redirect(`/booking/${quoteId}`);

  const { quote } = view;
  const account = user ? await accountCheckoutDefaults(createAdminClient(), user) : null;

  return (
    <PageShell
      title="Checkout"
      intro={user ? "Your details and card on file are filled in. Review and reserve." : "No account needed: add your details and pay with the card on file."}
    >
      <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
        <div className="min-w-0 space-y-6">
        <BookingDates
          vehicle={{ vehicleId: quote.vehicleId, timeZone: quote.vehicle.timeZone, locationLabel: quote.vehicle.locationLabel }}
          pickupAt={new Date(quote.pickupAt)}
          returnAt={new Date(quote.returnAt)}
          step="checkout"
          path={`/checkout/${quote.id}`}
          cal={Array.isArray(cal) ? cal[0] : cal}
        />
        <div className={`${cardCls} p-5`}>
          {/* Keyed by quote: new dates make a new quote, which needs its own payment idempotency key. */}
          <CheckoutForm
            key={quote.id}
            quoteId={quote.id}
            amountLabel={formatCents(quote.breakdown.dueNowCents)}
            backHref={`/booking/${quote.id}`}
            guest={!user}
            requestMode={quote.vehicle.bookingMode === "request"}
            docsOnFile={account?.onFile ?? []}
            fromAccount={Boolean(account?.contactName || account?.contactPhone)}
            initial={{
              idempotencyKey: randomUUID(),
              fieldErrors: {},
              values: {
                contactName: account?.contactName || SAMPLE_CONTACT_NAME,
                contactPhone: account?.contactPhone || SAMPLE_CONTACT_PHONE,
                cardExpiry: "",
                cardZip: "",
                guestEmail: user ? "" : sampleGuestEmail(),
                payWith: "saved",
              },
            }}
          />
        </div>
        </div>
        <aside className={`${cardCls} h-fit space-y-5 p-5`}>
          <TripSummary vehicle={quote.vehicle} pickupAt={quote.pickupAt} returnAt={quote.returnAt} compact />
          <hr className="border-gray-200" />
          <PriceBreakdownView price={quote.breakdown} heading="Amount due" />
        </aside>
      </div>
    </PageShell>
  );
}
