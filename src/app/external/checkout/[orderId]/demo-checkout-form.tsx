"use client";

import { useActionState, useState } from "react";
import { CreditCard, UserRoundCheck } from "lucide-react";
import { confirmExternalDemoAction, type ExternalDemoState } from "@/app/actions/external-demo";
import { CheckoutDocumentsNote } from "@/components/checkout-documents";
import { Field, Notice, RequiredMark, RequiredNote, btnPrimary } from "@/components/ui";
import type { DocumentKind } from "@/lib/pickup-tasks";

/**
 * Checkout for an external-source listing. Carrus Fleet listings (`ownFleet`)
 * check out like any Carrus reservation, with the card on file preselected.
 * An outside company's listing keeps the notice that Carrus does not book
 * with them.
 */
export function DemoCheckoutForm({
  orderId,
  guest,
  initial,
  ownFleet = false,
  amountLabel,
  docsOnFile = [],
  fromAccount = false,
}: {
  orderId?: string;
  /** Guest checkout: the offer to create the order from (no account needed). */
  guest?: Record<string, string>;
  initial: ExternalDemoState;
  ownFleet?: boolean;
  amountLabel?: string;
  /** Driver documents already on the account profile. */
  docsOnFile?: readonly DocumentKind[];
  fromAccount?: boolean;
}) {
  const [state, action, pending] = useActionState(confirmExternalDemoAction, initial);
  const [payWith, setPayWith] = useState<"saved" | "other">(initial.values.payWith ?? "saved");
  const e = state.fieldErrors;
  const tile = (active: boolean) =>
    `flex cursor-pointer items-start gap-3 rounded-2xl border p-4 transition-colors duration-300 ${active ? "border-accent bg-accent-soft/40" : "border-gray-300 hover:border-gray-500"}`;
  return (
    <form action={action} noValidate className="space-y-6">
      {orderId && <input type="hidden" name="orderId" value={orderId} />}
      {guest && (
        <>
          <input type="hidden" name="guest" value="1" />
          {Object.entries(guest).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
        </>
      )}
      {state.message && <Notice tone="error">{state.message}</Notice>}
      <fieldset className="space-y-4">
        <legend className="text-base font-semibold text-gray-900">Driver contact</legend>
        <RequiredNote />
        {fromAccount && (
          <p className="flex items-center gap-2 text-sm text-gray-600" data-testid="contact-from-account">
            <UserRoundCheck className="size-4 text-accent" aria-hidden /> Filled in from your account. Changes here are saved to your profile.
          </p>
        )}
        {guest && (
          <p className="flex items-center gap-2 text-sm text-gray-600" data-testid="contact-sample">
            <UserRoundCheck className="size-4 text-accent" aria-hidden /> Sample driver details are filled in so you can book right away. Replace them with your own if you like.
          </p>
        )}
        {guest && (
          <Field label="Email" name="guestEmail" type="email" required autoComplete="email" defaultValue={state.values.guestEmail} error={e.guestEmail} hint="Your confirmation and trip details are saved to this email. No account needed." />
        )}
        <Field label="Full name" name="contactName" required autoComplete="name" defaultValue={state.values.contactName} error={e.contactName} />
        <Field label="Mobile phone" name="contactPhone" type="tel" required autoComplete="tel" defaultValue={state.values.contactPhone} error={e.contactPhone} hint="Used for pickup updates." />
      </fieldset>
      {ownFleet && <CheckoutDocumentsNote onFile={docsOnFile} guest={Boolean(guest)} />}
      <fieldset className="space-y-4">
        <legend className="text-base font-semibold text-gray-900">Payment</legend>
        <div className="grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label="Payment method">
          <label className={tile(payWith === "saved")}>
            <input type="radio" name="payWith" value="saved" checked={payWith === "saved"} onChange={() => setPayWith("saved")} className="mt-1 size-4 accent-brand" />
            <span className="min-w-0">
              <span className="flex items-center gap-2 font-semibold text-gray-900"><CreditCard className="size-4 text-accent" aria-hidden /> Visa •••• 4242</span>
              <span className="mt-0.5 block text-sm text-gray-600">Card on file · expires 12/30</span>
            </span>
          </label>
          <label className={tile(payWith === "other")}>
            <input type="radio" name="payWith" value="other" checked={payWith === "other"} onChange={() => setPayWith("other")} className="mt-1 size-4 accent-brand" />
            <span className="min-w-0">
              <span className="block font-semibold text-gray-900">Use a different card</span>
              <span className="mt-0.5 block text-sm text-gray-600">Enter card details</span>
            </span>
          </label>
        </div>
        {payWith === "other" && (
          <div className="space-y-4">
            <Notice tone="warning" title="Test cards only">
              4242 4242 4242 4242 approves; 4000 0000 0000 0002 declines. Any future expiry, 3-digit code and 5-digit ZIP work. Card details are never stored.
            </Notice>
            <Field label="Card number" name="cardNumber" required inputMode="numeric" autoComplete="off" error={e.cardNumber} />
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label="Expiry (MM/YY)" name="cardExpiry" required placeholder="12/30" autoComplete="off" defaultValue={state.values.cardExpiry} error={e.cardExpiry} />
              <Field label="Security code" name="cardCvc" required inputMode="numeric" autoComplete="off" error={e.cardCvc} />
              <Field label="Billing ZIP" name="cardZip" required inputMode="numeric" autoComplete="off" defaultValue={state.values.cardZip} error={e.cardZip} />
            </div>
          </div>
        )}
      </fieldset>
      <label className="flex items-start gap-2 text-sm text-gray-800">
        <input type="checkbox" name="terms" className="mt-0.5 size-4 accent-brand" aria-invalid={Boolean(e.terms)} />
        <span>
          {ownFleet
            ? "I have reviewed the price and the cancellation policy, and I agree to the rental terms. I will bring a valid driver's license and proof of insurance to pickup."
            : "I understand this is a Carrus demo checkout. It does not reserve a car with the provider or charge a card. I must use the original listing to make a real booking."}
          <RequiredMark />
        </span>
      </label>
      {e.terms && <p className="text-sm font-bold text-red-700">{e.terms}</p>}
      <button type="submit" disabled={pending} className={btnPrimary}>
        {pending ? "Processing…" : ownFleet ? `Pay ${amountLabel ?? ""} and reserve`.replace("  ", " ") : "Complete demo checkout"}
      </button>
    </form>
  );
}
