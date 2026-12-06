"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth/session";
import { createAdminClient, createClient } from "@/lib/supabase/server";
import { generateDemoReviewData, removeDemoReviewData } from "@/server/admin/demo-review-data";
import { demoAccountsEnabled } from "@/server/demo-accounts";

const text = (form: FormData, key: string) => String(form.get(key) ?? "").trim();
const UUID = /^[0-9a-f-]{36}$/i;

/** Back to the admin page the form came from, with a result for its notice. */
function done(form: FormData, result: string, detail?: string): never {
  const back = text(form, "back");
  const path = /^\/admin(\/[a-z0-9/-]*)?(\?[a-z0-9=&_-]*)?$/i.test(back) ? back : "/admin";
  revalidatePath("/admin", "layout");
  const params = new URLSearchParams({ result });
  if (detail) params.set("detail", detail.slice(0, 200));
  const [base, query] = path.split("?");
  const merged = new URLSearchParams(query);
  merged.delete("result");
  merged.delete("detail");
  for (const [k, v] of params) merged.set(k, v);
  redirect(`${base}?${merged.toString()}`);
}

// Every function below checks the administrator role inside the database, so
// a forged form from a non-admin fails there even though these actions are public.

export async function setPartnerStatusAction(form: FormData) {
  const id = text(form, "partnerId");
  if (!UUID.test(id)) done(form, "error", "Partner not found");
  const db = await createClient();
  const { error } = await db.rpc("admin_set_partner_status", { _partner: id, _status: text(form, "status"), _reason: text(form, "reason") });
  done(form, error ? "error" : "partner_status", error?.message);
}

export async function setListingStatusAction(form: FormData) {
  const id = text(form, "vehicleId");
  if (!UUID.test(id)) done(form, "error", "Listing not found");
  const db = await createClient();
  const { error } = await db.rpc("admin_set_listing_status", { _vehicle: id, _status: text(form, "status"), _reason: text(form, "reason") });
  revalidatePath("/search");
  done(form, error ? "error" : "listing_status", error?.message);
}

export async function setAccountStatusAction(form: FormData) {
  const id = text(form, "userId");
  const status = text(form, "status");
  if (!UUID.test(id)) done(form, "error", "Account not found");
  const db = await createClient();
  const { error } = await db.rpc("admin_set_account_status", { _user: id, _status: status, _reason: text(form, "reason") });
  if (error) done(form, "error", error.message);
  // The database accepted the change, so the caller is an admin: also stop
  // (or restore) sign-in for the account. A ban of about 100 years is Supabase's
  // way to block an account until it is lifted.
  const { error: banError } = await createAdminClient().auth.admin.updateUserById(id, { ban_duration: status === "suspended" ? "876000h" : "none" });
  done(form, banError ? "error" : "account", banError ? `Status saved, but sign-in could not be ${status === "suspended" ? "blocked" : "restored"}: ${banError.message}` : undefined);
}

export async function setAdminRoleAction(form: FormData) {
  const id = text(form, "userId");
  if (!UUID.test(id)) done(form, "error", "Account not found");
  const db = await createClient();
  const { error } = await db.rpc("admin_set_admin_role", { _user: id, _grant: text(form, "grant") === "true" });
  done(form, error ? "error" : "role", error?.message);
}

export async function setSupportStatusAction(form: FormData) {
  const id = text(form, "requestId");
  if (!UUID.test(id)) done(form, "error", "Support request not found");
  const db = await createClient();
  const { error } = await db.rpc("admin_set_support_status", { _request: id, _status: text(form, "status") });
  done(form, error ? "error" : "support", error?.message);
}

/**
 * Permanently deletes a support request (spam, abuse, test messages). The
 * form must carry the confirmation checkbox; the database re-checks the admin
 * role and keeps only "ticket #N deleted" in the audit log, never the message.
 */
export async function deleteSupportRequestAction(form: FormData) {
  const id = text(form, "requestId");
  if (!UUID.test(id)) done(form, "error", "Support request not found");
  if (text(form, "confirm") !== "delete") done(form, "error", "Confirm that the ticket should be permanently deleted");
  const db = await createClient();
  const { data, error } = await db.rpc("admin_delete_support_request", { _request: id, _reason: text(form, "reason") });
  done(form, error ? "error" : "support_deleted", error ? error.message : `Ticket #${data} was permanently deleted.`);
}

/** Admin-only tools that fill the review queues with clearly fake demo records. */
async function requireDemoAdmin(form: FormData) {
  const user = await getSessionUser();
  if (!user?.roles.includes("admin")) done(form, "error", "Administrator access required");
  if (!demoAccountsEnabled()) done(form, "error", "Demo data is turned off on this site (DEMO_ACCOUNTS).");
}

export async function generateDemoReviewDataAction(form: FormData) {
  await requireDemoAdmin(form);
  let summary: string;
  try {
    summary = await generateDemoReviewData(createAdminClient());
  } catch (error) {
    done(form, "error", error instanceof Error ? error.message : "Demo data could not be created");
  }
  revalidatePath("/search");
  done(form, "demo", summary);
}

export async function removeDemoReviewDataAction(form: FormData) {
  await requireDemoAdmin(form);
  let summary: string;
  try {
    summary = await removeDemoReviewData(createAdminClient());
  } catch (error) {
    done(form, "error", error instanceof Error ? error.message : "Demo data could not be removed");
  }
  revalidatePath("/search");
  done(form, "demo", summary);
}
