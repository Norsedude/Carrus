"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { FormState } from "@/app/actions/auth";
import { requireRole } from "@/lib/auth/session";
import { createAdminClient, createClient } from "@/lib/supabase/server";
import { getCustomerAccess } from "@/server/booking/access";
import { fileDispute, resolveDispute } from "@/server/disputes/service";

const text = (form: FormData, key: string) => String(form.get(key) ?? "");
const isUuid = (s: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);

/**
 * TC-DS01, TC-DS03, TC-DS04. The booking's customer (signed in, or the guest
 * who booked in this browser) disputes one return fee.
 */
export async function fileDisputeAction(_prev: FormState, form: FormData): Promise<FormState> {
  const bookingId = text(form, "bookingId");
  const values = { charge: text(form, "charge"), reason: text(form, "reason") };
  if (!isUuid(bookingId)) return { tone: "error", message: "Reservation not found.", fieldErrors: {}, values };
  const access = await getCustomerAccess(bookingId);
  if (!access) redirect(`/login?next=${encodeURIComponent(`/bookings/${bookingId}/dispute`)}`);

  const result = await fileDispute(createAdminClient(), access.actorId, bookingId, values.charge, values.reason);
  if (!result.ok) return { tone: "error", message: result.message, fieldErrors: result.fieldErrors, values };

  revalidatePath(`/trips/${bookingId}`);
  revalidatePath(`/bookings/${bookingId}/confirmation`);
  revalidatePath(`/partner/reservations/${bookingId}`);
  revalidatePath("/admin");
  redirect(`${access.home}?disputed=${encodeURIComponent(result.reference)}`);
}

/** TC-DS02. An administrator reverses or keeps a disputed fee, with a reason. */
export async function resolveDisputeAction(_prev: FormState, form: FormData): Promise<FormState> {
  const disputeId = text(form, "disputeId");
  await requireRole("admin", `/admin/disputes/${disputeId}`);
  const values = { decision: text(form, "decision"), reason: text(form, "reason") };
  if (!isUuid(disputeId)) return { tone: "error", message: "Dispute not found.", fieldErrors: {}, values };

  const result = await resolveDispute(await createClient(), disputeId, values.decision, values.reason);
  if (!result.ok) return { tone: "error", message: result.message, fieldErrors: result.fieldErrors, values };

  const { data } = await createAdminClient().from("disputes").select("booking_id").eq("id", disputeId).maybeSingle();
  if (data) {
    revalidatePath(`/trips/${data.booking_id}`);
    revalidatePath(`/bookings/${data.booking_id}/confirmation`);
    revalidatePath(`/partner/reservations/${data.booking_id}`);
  }
  revalidatePath("/admin");
  revalidatePath(`/admin/disputes/${disputeId}`);
  redirect(`/admin/disputes/${disputeId}?resolved=1`);
}
