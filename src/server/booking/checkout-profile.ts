import "server-only";
import { SAMPLE_CONTACT_NAME, SAMPLE_CONTACT_PHONE } from "@/lib/sample-contact";
import { profileDocumentKinds } from "@/server/booking/pickup-prep";
import type { Db } from "@/server/vehicles/repository";

// What an account already brings to checkout, and what it learns from it.

const FIXTURE_SUFFIX = / \((CUSTOMER|PARTNER)-\d+\)$/;

/** Contact details to prefill for a signed-in renter, and the documents on their profile. */
export async function accountCheckoutDefaults(admin: Db, user: { id: string; email: string; displayName: string }) {
  const [{ data: profile }, kinds] = await Promise.all([
    admin.from("profiles").select("display_name, phone").eq("id", user.id).maybeSingle(),
    profileDocumentKinds(admin, [user.id]),
  ]);
  return {
    contactName: (profile?.display_name || user.displayName || "").replace(FIXTURE_SUFFIX, ""),
    contactPhone: profile?.phone ?? "",
    email: user.email,
    onFile: kinds.get(user.id) ?? [],
  };
}

/** Saves the name and phone used at checkout on the profile, so the next checkout is filled in. */
export async function fillProfileGaps(admin: Db, userId: string, name: string, phone: string): Promise<void> {
  const { data: profile } = await admin.from("profiles").select("display_name, phone").eq("id", userId).maybeSingle();
  const update: { display_name?: string; phone?: string } = {};
  // The prefilled sample details are never saved as the renter's own.
  if (phone && phone !== SAMPLE_CONTACT_PHONE && phone !== profile?.phone) update.phone = phone;
  if (name && name !== SAMPLE_CONTACT_NAME && !profile?.display_name?.trim()) update.display_name = name;
  if (Object.keys(update).length) await admin.from("profiles").update(update).eq("id", userId);
}
