"use server";

import { getSessionUser } from "@/lib/auth/session";
import { RATE_LIMITED_MESSAGE, allowRequest } from "@/lib/rate-limit";
import { SUPPORT } from "@/lib/support";
import { createAdminClient } from "@/lib/supabase/server";
import { validateSupportMessage, type SupportErrors, type SupportValues } from "@/server/support/validate";

export type SupportState = {
  status: "idle" | "sent" | "error";
  message?: string;
  /** Ticket number shown to the customer after a successful send. */
  ticket?: number;
  fieldErrors: SupportErrors;
  values: SupportValues;
};

const text = (form: FormData, key: string) => String(form.get(key) ?? "");

/** Saves a customer's question for the support team. Anyone can send one; no account needed. */
export async function sendSupportMessageAction(_prev: SupportState, form: FormData): Promise<SupportState> {
  const values: SupportValues = { name: text(form, "name"), email: text(form, "email"), topic: text(form, "topic"), message: text(form, "message") };

  // Hidden field that people never see; bots fill it. Pretend it worked.
  if (text(form, "website")) return { status: "sent", fieldErrors: {}, values };

  const parsed = validateSupportMessage(values);
  if (!parsed.ok) return { status: "error", fieldErrors: parsed.fieldErrors, values, message: "Please fix the highlighted fields." };
  if (!(await allowRequest("support", parsed.data.email))) return { status: "error", fieldErrors: {}, values, message: RATE_LIMITED_MESSAGE };

  const user = await getSessionUser();
  const { data, error } = await createAdminClient()
    .from("support_requests")
    .insert({ user_id: user?.id ?? null, ...parsed.data })
    .select("ticket_number")
    .single();
  if (error || !data) {
    return { status: "error", fieldErrors: {}, values, message: `We couldn't send that just now. Please try again, or call us at ${SUPPORT.phoneDisplay}.` };
  }
  return { status: "sent", ticket: data.ticket_number, fieldErrors: {}, values: { ...values, ...parsed.data } };
}
