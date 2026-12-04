"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { CreditCard, UserRoundCheck } from "lucide-react";
import { checkoutAction, type CheckoutState } from "@/app/actions/booking";
import { CheckoutDocumentsNote } from "@/components/checkout-documents";
import { Field, Notice, RequiredMark, RequiredNote, btnPrimary, btnSecondary } from "@/components/ui";
import type { DocumentKind } from "@/lib/pickup-tasks";

export function CheckoutForm({
  quoteId,
  initial,
  amountLabel,
  backHref,
  guest = false,
  requestMode = false,
  docsOnFile = [],
  fromAccount = false,
}: {
  quoteId: string;
  initial: CheckoutState;
  amountLabel: string;
  backHref: string;
  guest?: boolean;
  requestMode?: boolean;
  /** Driver documents already on the account profile. */
  docsOnFile?: readonly DocumentKind[];
  /** Contact details were filled in from the account. */
  fromAccount?: boolean;
}) {
  const [state, action, pending] = useActionState(checkoutAction, initial);
  const [payWith, setPayWith] = useState<"saved" | "other">(initial.values.payWith ?? "saved");
  const e = state.fieldErrors;
  const tile = (active: boolean) =>
    `flex cursor-pointer items-start gap-3 rounded-2xl border p-4 transition-colors duration-300 ${active ? "border-accent bg-accent-soft/40" : "border-gray-300 hover:border-gray-500"}`;

  if (state.blocked) {
    return (
      <div className="space-y-3" data-testid="checkout-blocked">
        <Notice tone={state.tone ?? "error"} title="Booking not completed">{state.message}</Notice>
        <Link href={backHref} className={btnPrimary}>Back to the vehicle</Link>
      </div>
    );
  }

  return (
    <form action={action} noValidate className="space-y-6">
      <input type="hidden" name="quoteId" value={quoteId} />
      <input type="hidden" name="idempotencyKey" value={state.idempotencyKey} />
      {state.message && (
        <Notice tone={state.tone ?? "error"}>
          <span data-testid="checkout-message">{state.message}</span>
        </Notice>
      )}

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
          <Field
            label="Email"
            name="guestEmail"
            type="email"
            required
            autoComplete="email"
            defaultValue={state.values.guestEmail}
            error={e.guestEmail}
            hint="Your confirmation is saved to this email. No account or password needed."
          />
        )}
        <Field label="Full name" name="contactName" required autoComplete="name" defaultValue={state.values.contactName} error={e.contactName} />
        <Field label="Mobile phone" name="contactPhone" type="tel" required autoComplete="tel" defaultValue={state.values.contactPhone} error={e.contactPhone} hint="Shared with the rental partner for this reservation." />
      </fieldset>

      <CheckoutDocumentsNote onFile={docsOnFile} guest={guest} />

      <fieldset className="space-y-4">
        <legend className="text-base font-semibold text-gray-900">Payment (demo)</legend>
        <div className="grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label="Payment method">
          <label className={tile(payWith === "saved")}>
            <input type="radio" name="payWith" value="saved" checked={payWith === "saved"} onChange={() => setPayWith("saved")} className="mt-1 size-4 accent-brand" />
            <span className="min-w-0">
              <span className="flex items-center gap-2 font-semibold text-gray-900"><CreditCard className="size-4 text-accent" aria-hidden /> Demo Visa •••• 4242</span>
              <span className="mt-0.5 block text-sm text-gray-600">Card on file · expires 12/30</span>
            </span>
          </label>
          <label className={tile(payWith === "other")}>
            <input type="radio" name="payWith" value="other" checked={payWith === "other"} onChange={() => setPayWith("other")} className="mt-1 size-4 accent-brand" />
            <span className="min-w-0">
              <span className="block font-semibold text-gray-900">Use a different test card</span>
              <span className="mt-0.5 block text-sm text-gray-600">Try a decline or a slow approval</span>
            </span>
          </label>
        </div>
        <p className="text-sm text-gray-600" data-testid="demo-card-note">
          Simulated payment: every account and guest has this demo card on file, so you can check out without typing card details. No real charge is made.
        </p>
        {payWith === "other" && (
          <div className="space-y-4">
            <Notice tone="warning" title="Do not enter a real card.">
              <code className="font-mono">4242 4242 4242 4242</code> approves, <code className="font-mono">4000 0000 0000 0002</code> declines,{" "}
              <code className="font-mono">4000 0000 0000 0077</code> approves after a short delay. Any future expiry, any 3-digit code and any 5-digit
              ZIP work. Card details are not stored.
            </Notice>
            <Field label="Card number" name="cardNumber" required inputMode="numeric" autoComplete="off" error={e.cardNumber} />
            <div className="grid grid-cols-3 gap-3">
              <Field label="Expiry (MM/YY)" name="cardExpiry" required autoComplete="off" placeholder="12/30" defaultValue={state.values.cardExpiry} error={e.cardExpiry} />
              <Field label="Security code" name="cardCvc" required inputMode="numeric" autoComplete="off" error={e.cardCvc} />
              <Field label="Billing ZIP" name="cardZip" required inputMode="numeric" autoComplete="off" defaultValue={state.values.cardZip} error={e.cardZip} />
            </div>
          </div>
        )}
      </fieldset>

      <div>
        <label className="flex items-start gap-2 text-sm text-gray-800">
          <input type="checkbox" name="terms" className="mt-0.5 size-4 accent-brand" aria-invalid={e.terms ? true : undefined} aria-describedby={e.terms ? "terms-error" : undefined} />
          <span>
            I have reviewed the price, the cancellation policy and the charges that can apply at return, and I agree to the
            rental terms for this prototype.<RequiredMark />
          </span>
        </label>
        {e.terms && <p id="terms-error" className="mt-1 text-sm font-medium text-red-700">{e.terms}</p>}
      </div>

      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={pending} className={btnPrimary}>
          {pending ? "Processing…" : `Pay ${amountLabel} and ${requestMode ? "request" : "reserve"}`}
        </button>
        <Link href={backHref} className={btnSecondary}>Cancel</Link>
      </div>
      <p role="status" className="text-sm text-gray-600">{pending ? "Processing your simulated payment. Please do not close this page." : ""}</p>
    </form>
  );
}
