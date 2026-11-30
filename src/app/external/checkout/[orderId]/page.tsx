import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { DemoCheckoutForm } from "./demo-checkout-form";
import { CheckoutSummary } from "../checkout-summary";
import { Notice, PageShell, cardCls } from "@/components/ui";
import { requireUser } from "@/lib/auth/session";
import { getNow } from "@/lib/clock";
import { formatCents } from "@/lib/money";
import { createAdminClient, createClient } from "@/lib/supabase/server";
import { SAMPLE_CONTACT_NAME, SAMPLE_CONTACT_PHONE } from "@/lib/sample-contact";
import { accountCheckoutDefaults } from "@/server/booking/checkout-profile";
import { isOwnFleet } from "@/server/booking/external-trip";
import type { VehicleListing } from "@/server/search/types";

export const metadata: Metadata = { title: "Checkout" };

export default async function ExternalCheckoutPage({ params }: { params: Promise<{ orderId: string }> }) {
  const { orderId } = await params;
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
  return (
    <PageShell title="Checkout" intro={own ? "Confirm the driver and pay with the card on file." : `Review this ${order.provider_name} offer and simulate a Carrus checkout.`}>
      {!own && (
        <Notice tone="warning" title="This does not reserve the provider's vehicle">
          Carrus will not contact {order.provider_name} to create a booking or take a payment. For a real rental, use the <a href={order.source_url} target="_blank" rel="noopener noreferrer" className="font-bold underline">original listing</a>.
        </Notice>
      )}
      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_380px]">
        <section className={`${cardCls} p-5 sm:p-6`}>
          {expired ? <Notice tone="error">This price quote has expired. Return to search for a fresh offer.</Notice> : (
            <DemoCheckoutForm
              orderId={order.id}
              ownFleet={own}
              amountLabel={formatCents(order.total_cents)}
              docsOnFile={account.onFile}
              fromAccount={Boolean(account.contactName || account.contactPhone)}
              initial={{ fieldErrors: {}, values: { contactName: account.contactName || SAMPLE_CONTACT_NAME, contactPhone: account.contactPhone || SAMPLE_CONTACT_PHONE, cardExpiry: "", cardZip: "", payWith: "saved" } }}
            />
          )}
        </section>
        <CheckoutSummary listing={listing} pickupAt={order.pickup_at} returnAt={order.return_at} ownFleet={own} sourceUrl={order.source_url} />
      </div>
      <p className="mt-5"><Link href="/search" className="font-medium text-gray-900 underline underline-offset-4">Back to search</Link></p>
    </PageShell>
  );
}
