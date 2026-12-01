"use server";

import { randomUUID } from "node:crypto";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getSessionUser } from "@/lib/auth/session";
import { grantGuestAccess } from "@/lib/guest-access";
import { RATE_LIMITED_MESSAGE, allowRequest } from "@/lib/rate-limit";
import { getNow } from "@/lib/clock";
import { createAdminClient } from "@/lib/supabase/server";
import { guestUserId } from "@/server/booking/guest";
import { createQuote, submitCheckout } from "@/server/booking/service";
import { SAVED_DEMO_CARD, validateCard, type CardFieldErrors } from "@/server/payments/simulated";
import { notifyPickupPrep } from "@/server/booking/pickup-prep";
import { fillProfileGaps } from "@/server/booking/checkout-profile";
import { validateDates } from "@/server/search/validator";
import { getVehicleRow } from "@/server/vehicles/repository";

const text = (form: FormData, key: string) => String(form.get(key) ?? "").trim();

/**
 * "Reserve" from a vehicle or compare page: creates a server-priced quote and
 * moves to preconfirmation. Creates no booking and takes no hold.
 */
export async function startBookingAction(form: FormData) {
  const vehicleId = text(form, "vehicleId");
  const pickup = text(form, "pickup");
  const ret = text(form, "return");
  const location = text(form, "location");
  const back = text(form, "back");
  const backPath = back.startsWith("/compare") || back.startsWith("/vehicles/") ? back : `/vehicles/${vehicleId}`;
  const withFlag = (flag: string) => `${backPath}${backPath.includes("?") ? "&" : "?"}${flag}`;

  const admin = createAdminClient();
  const row = await getVehicleRow(admin, vehicleId);
  if (!row) redirect("/");
  const dates = validateDates(pickup, ret, row.time_zone, getNow());
  if (!dates.ok) redirect(withFlag("problem=dates"));

  const user = await getSessionUser();
  let quote: Awaited<ReturnType<typeof createQuote>>;
  try {
    quote = await createQuote(admin, {
      vehicleId,
      pickupAt: dates.pickupAt,
      returnAt: dates.returnAt,
      userId: user?.id ?? null,
    });
  } catch (error) {
    // Show the renter a message on the listing instead of an error page.
    console.error("[booking] quote failed", error);
    redirect(withFlag("problem=error"));
  }
  if (!quote.ok) redirect(withFlag(`problem=unavailable&vehicle=${vehicleId}`));
  void location;
  redirect(`/booking/${quote.quoteId}`);
}

export type CheckoutState = {
  idempotencyKey: string;
  message?: string;
  tone?: "error" | "warning";
  fieldErrors: CardFieldErrors & Partial<Record<"contactName" | "contactPhone" | "terms" | "guestEmail", string>>;
  values: { contactName: string; contactPhone: string; cardExpiry: string; cardZip: string; guestEmail?: string; payWith?: "saved" | "other" };
  blocked?: boolean;
};

const contactSchema = z.object({
  contactName: z.string().min(2, "Enter the driver's full name").max(80, "Name is too long"),
  contactPhone: z
    .string()
    .regex(/^[0-9+() .-]{7,20}$/, "Enter a phone number, for example 408-555-0101"),
});

const guestEmailSchema = z.email("Enter the email for your confirmation").max(254);

/**
 * Checkout submit. Signed-in users book as themselves; guests only give an
 * email, and the booking is filed under that email (see server/booking/guest).
 * The browser supplies no price, user id or payment status.
 */
export async function checkoutAction(prev: CheckoutState, form: FormData): Promise<CheckoutState> {
  const quoteId = text(form, "quoteId");
  const user = await getSessionUser();

  const values = {
    contactName: text(form, "contactName"),
    contactPhone: text(form, "contactPhone"),
    cardExpiry: text(form, "cardExpiry"),
    cardZip: text(form, "cardZip"),
    guestEmail: text(form, "guestEmail"),
    payWith: (text(form, "payWith") === "other" ? "other" : "saved") as "saved" | "other",
  };
  // Default: the demo card on file (every account and guest has it).
  const card =
    values.payWith === "saved"
      ? { number: SAVED_DEMO_CARD.number, expiry: SAVED_DEMO_CARD.expiry, cvc: SAVED_DEMO_CARD.cvc, zip: SAVED_DEMO_CARD.zip }
      : { number: text(form, "cardNumber"), expiry: values.cardExpiry, cvc: text(form, "cardCvc"), zip: values.cardZip };
  // Validation failures never reach the booking tables, so the key is reused.
  const idempotencyKey = text(form, "idempotencyKey") || prev.idempotencyKey;

  const fieldErrors: CheckoutState["fieldErrors"] = { ...validateCard(card, getNow()) };
  const contact = contactSchema.safeParse(values);
  if (!contact.success) {
    for (const issue of contact.error.issues) {
      const key = issue.path[0] as "contactName" | "contactPhone";
      fieldErrors[key] ??= issue.message;
    }
  }
  if (!user && !guestEmailSchema.safeParse(values.guestEmail).success) fieldErrors.guestEmail = "Enter the email for your confirmation";
  const admin = createAdminClient();
  if (form.get("terms") !== "on") fieldErrors.terms = "Accept the rental terms to continue";
  if (Object.keys(fieldErrors).length > 0) {
    return { idempotencyKey, fieldErrors, values, tone: "error", message: "Fix the highlighted fields. You have not been charged." };
  }

  if (!user && !(await allowRequest("guestCheckout"))) {
    return { idempotencyKey, fieldErrors: {}, values, tone: "error", message: `${RATE_LIMITED_MESSAGE} You have not been charged.` };
  }
  let userId = user?.id;
  if (!userId) {
    try {
      userId = await guestUserId(admin, values.guestEmail, values.contactName);
    } catch {
      return { idempotencyKey, fieldErrors: {}, values, tone: "error", message: "We could not start a guest checkout right now. You have not been charged. Please try again." };
    }
  }

  const outcome = await submitCheckout(admin, {
    userId,
    quoteId,
    idempotencyKey,
    contactName: values.contactName,
    contactPhone: values.contactPhone,
    cardNumber: card.number,
  });

  if (outcome.status === "confirmed") {
    if (!user) await grantGuestAccess("booking", outcome.bookingId);
    if (user) await fillProfileGaps(admin, user.id, values.contactName, values.contactPhone);
    await notifyPickupPrep(admin, outcome.bookingId).catch(() => undefined);
    redirect(`/bookings/${outcome.bookingId}/confirmation`);
  }

  // Any completed, unsuccessful attempt gets a fresh key so a retry is a new attempt.
  const next = { idempotencyKey: randomUUID(), fieldErrors: {}, values };
  switch (outcome.status) {
    case "payment_failed":
      return { ...next, tone: "error", message: "Your card was declined. No reservation was created and nothing was charged. You can try another test card." };
    case "unavailable":
      return { ...next, blocked: true, tone: "error", message: "This vehicle was just reserved by someone else for these dates. You have not been charged." };
    case "expired_refunded":
      return { ...next, blocked: true, tone: "warning", message: "Your checkout hold expired before payment completed. The simulated payment was refunded and no booking was created. Please start again." };
    case "idempotency_mismatch":
      return { ...next, tone: "warning", message: "This form was already submitted with different details. Review the details and submit again." };
    default:
      return {
        ...next,
        blocked: true,
        tone: "error",
        message:
          outcome.code === "quote_expired"
            ? "This price quote has expired. Go back to the vehicle to get a current price."
            : outcome.code === "price_changed"
              ? "The price for this vehicle changed after your quote. Go back to the vehicle to see the current price."
              : "We could not complete this booking. You have not been charged.",
      };
  }
}
