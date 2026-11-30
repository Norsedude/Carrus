"use client";

import { useActionState } from "react";
import type { FormState } from "@/app/actions/auth";
import { fileDisputeAction, resolveDisputeAction } from "@/app/actions/dispute";
import { Notice, btnPrimary, inputCls } from "@/components/ui";
import { MAX_REASON_LENGTH } from "@/server/disputes/rules";

const empty: FormState = { fieldErrors: {}, values: {} };

function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return <p id={id} className="mt-1 text-sm font-medium text-red-700">{message}</p>;
}

function ReasonField({ label, hint, value, error }: { label: string; hint: string; value?: string; error?: string }) {
  return (
    <div>
      <label htmlFor="dispute-reason" className="mb-1.5 block text-sm font-medium text-gray-800">{label}</label>
      <textarea
        id="dispute-reason"
        name="reason"
        rows={4}
        maxLength={MAX_REASON_LENGTH}
        defaultValue={value}
        aria-invalid={error ? true : undefined}
        aria-describedby={["dispute-reason-hint", error ? "dispute-reason-error" : null].filter(Boolean).join(" ")}
        className={inputCls}
      />
      <p id="dispute-reason-hint" className="mt-1 text-xs text-gray-600">{hint}</p>
      <FieldError id="dispute-reason-error" message={error} />
    </div>
  );
}

/**
 * TC-DS01 and TC-DS03: choose one fee and give a reason of at least 10
 * characters. Validation happens on the server so the rule is in one place;
 * the browser does not block a short reason, so the message is always shown.
 */
export function DisputeForm({ bookingId, fees }: { bookingId: string; fees: { kind: string; label: string }[] }) {
  const [state, action, pending] = useActionState(fileDisputeAction, empty);
  const chosen = state.values.charge ?? (fees.length === 1 ? fees[0].kind : "");
  return (
    <form action={action} className="space-y-4" noValidate>
      <input type="hidden" name="bookingId" value={bookingId} />
      {state.message && <Notice tone="error">{state.message}</Notice>}
      <fieldset aria-describedby={state.fieldErrors.charge ? "dispute-charge-error" : undefined}>
        <legend className="mb-1.5 text-sm font-medium text-gray-800">Which charge?</legend>
        <div className="space-y-2">
          {fees.map((f) => (
            <label key={f.kind} className="flex items-center gap-2 text-sm text-gray-900">
              <input type="radio" name="charge" value={f.kind} defaultChecked={chosen === f.kind} className="size-4" />
              {f.label}
            </label>
          ))}
        </div>
        <FieldError id="dispute-charge-error" message={state.fieldErrors.charge} />
      </fieldset>
      <ReasonField
        label="Reason"
        hint="At least 10 characters. Say what you think is wrong; the reviewer sees the pickup and return photos."
        value={state.values.reason}
        error={state.fieldErrors.reason}
      />
      <button type="submit" disabled={pending} className={btnPrimary}>{pending ? "Submitting…" : "Submit"}</button>
    </form>
  );
}

/** TC-DS02: the administrator's decision and reason. */
export function ResolveDisputeForm({ disputeId, chargeLabel }: { disputeId: string; chargeLabel: string }) {
  const [state, action, pending] = useActionState(resolveDisputeAction, empty);
  return (
    <form action={action} className="space-y-4" noValidate>
      <input type="hidden" name="disputeId" value={disputeId} />
      {state.message && <Notice tone="error">{state.message}</Notice>}
      <fieldset aria-describedby={state.fieldErrors.decision ? "dispute-decision-error" : undefined}>
        <legend className="mb-1.5 text-sm font-medium text-gray-800">Decision on the {chargeLabel}</legend>
        <div className="space-y-2">
          <label className="flex items-center gap-2 text-sm text-gray-900">
            <input type="radio" name="decision" value="reverse" defaultChecked={state.values.decision === "reverse"} className="size-4" />
            Reverse charge (refund the customer)
          </label>
          <label className="flex items-center gap-2 text-sm text-gray-900">
            <input type="radio" name="decision" value="keep" defaultChecked={state.values.decision === "keep"} className="size-4" />
            Keep charge
          </label>
        </div>
        <FieldError id="dispute-decision-error" message={state.fieldErrors.decision} />
      </fieldset>
      <ReasonField
        label="Reason"
        hint="At least 10 characters. The customer and the partner both see it."
        value={state.values.reason}
        error={state.fieldErrors.reason}
      />
      <button type="submit" disabled={pending} className={btnPrimary}>{pending ? "Saving…" : "Confirm"}</button>
    </form>
  );
}
