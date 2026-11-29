import "server-only";
import { createHmac, randomBytes } from "node:crypto";
import type { Db } from "@/server/vehicles/repository";

// Shared demo logins for class demos: a verified partner with three listed
// cars and a plain customer. Off on production unless DEMO_ACCOUNTS=true.
// The password is derived from the server secret, so it is stable per
// project, shown only on /demo, and changes if the secret is rotated.

export const DEMO_ACCOUNTS = {
  partner: { email: "demo.partner@carrus.demo", name: "Carrus Demo Fleet" },
  customer: { email: "demo.customer@carrus.demo", name: "Demo Customer" },
} as const;
export type DemoRole = keyof typeof DEMO_ACCOUNTS;

export function demoAccountsEnabled(): boolean {
  if (process.env.DEMO_ACCOUNTS === "true") return true;
  if (process.env.DEMO_ACCOUNTS === "false") return false;
  return process.env.NODE_ENV !== "production" && process.env.APP_ENV !== "production";
}

export function demoPassword(): string {
  const secret = process.env.SUPABASE_SECRET_KEY ?? "local";
  return `Demo-${createHmac("sha256", secret).update("carrus-demo-accounts-v1").digest("base64url").slice(0, 10)}`;
}

async function findUserId(admin: Db, email: string): Promise<string | null> {
  for (let page = 1; page <= 20; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw new Error(error.message);
    const hit = data.users.find((u) => u.email?.toLowerCase() === email);
    if (hit) return hit.id;
    if (data.users.length < 200) return null;
  }
  return null;
}

async function ensureUser(admin: Db, role: DemoRole): Promise<string> {
  const { email, name } = DEMO_ACCOUNTS[role];
  const password = demoPassword();
  const existing = await findUserId(admin, email);
  if (existing) {
    await admin.auth.admin.updateUserById(existing, { password, email_confirm: true });
    return existing;
  }
  const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { display_name: name } });
  if (error || !data.user) throw new Error(`create ${email}: ${error?.message}`);
  return data.user.id;
}

const DEMO_FLEET = [
  { make: "Ford", model: "Mustang", year: 2024, color: "Gray", type: "Sports", seats: 4, daily: 8900, photo: "/vehicles/ford-mustang.jpg", mode: "instant" },
  { make: "Toyota", model: "Land Cruiser", year: 2024, color: "Green", type: "SUV", seats: 5, daily: 11900, photo: "/vehicles/toyota-land-cruiser.jpg", mode: "request" },
  { make: "Ford", model: "Explorer", year: 2024, color: "Black", type: "SUV", seats: 7, daily: 8400, photo: "/vehicles/ford-explorer.jpg", mode: "instant" },
] as const;

const DEMO_PICKUP =
  "Take the free shuttle to the SJC Rental Car Center. Our demo desk is on level 1, stall row D. " +
  "Show your reservation reference and the driver's license you uploaded; we walk around the car with you, then hand over the keys. " +
  "Return to the same row and leave the keys at the desk.";

async function ensurePartner(admin: Db, userId: string): Promise<void> {
  let { data: partner } = await admin.from("partners").select("id").eq("owner_user_id", userId).maybeSingle();
  if (!partner) {
    const { data, error } = await admin.from("partners").insert({ owner_user_id: userId, kind: "company", display_name: DEMO_ACCOUNTS.partner.name, verification_status: "verified" }).select("id").single();
    if (error || !data) throw new Error(`demo partner: ${error?.message}`);
    partner = data;
    await admin.from("partner_applications").insert({ partner_id: data.id, contact_email: DEMO_ACCOUNTS.partner.email, fleet_size: DEMO_FLEET.length, reviewed_at: new Date().toISOString(), notes: "Demo account" });
  } else {
    await admin.from("partners").update({ verification_status: "verified" }).eq("id", partner.id);
  }
  await admin.from("user_roles").upsert({ user_id: userId, role: "partner" }, { onConflict: "user_id,role", ignoreDuplicates: true });

  const { count } = await admin.from("vehicles").select("id", { count: "exact", head: true }).eq("partner_id", partner.id);
  if ((count ?? 0) > 0) {
    await admin.from("vehicles").update({ pickup_instructions: DEMO_PICKUP }).eq("partner_id", partner.id).is("pickup_instructions", null);
    return;
  }
  const [{ data: provider }, { data: policy }] = await Promise.all([
    admin.from("providers").select("id").eq("adapter_key", "carrus").single(),
    admin.from("pricing_policies").select("id").eq("key", "flat-fees").eq("version", 1).single(),
  ]);
  if (!provider || !policy) throw new Error("demo fleet: provider or pricing policy missing");
  const now = Date.now();
  for (const [i, car] of DEMO_FLEET.entries()) {
    const { data: v, error } = await admin
      .from("vehicles")
      .insert({
        public_code: `DEMO-${randomBytes(3).toString("hex").toUpperCase()}`,
        partner_id: partner.id,
        provider_id: provider.id,
        pricing_policy_id: policy.id,
        make: car.make,
        model: car.model,
        year: car.year,
        color: car.color,
        vehicle_type: car.type,
        seats: car.seats,
        transmission: "Automatic",
        description: `Demo listing from the ${DEMO_ACCOUNTS.partner.name}. Bookings use simulated payments.`,
        pickup_instructions: DEMO_PICKUP,
        location_label: "San José Mineta International Airport (SJC)",
        latitude: 37.3639 + (i - 1) * 0.004,
        longitude: -121.9289 + (i - 1) * 0.005,
        time_zone: "America/Los_Angeles",
        daily_rate_cents: car.daily,
        booking_mode: car.mode,
        lifecycle_status: "published",
        approved_at: new Date().toISOString(),
      })
      .select("id")
      .single();
    if (error || !v) throw new Error(`demo vehicle: ${error?.message}`);
    await admin.from("vehicle_photos").insert({ vehicle_id: v.id, storage_path: car.photo, position: 0, is_primary: true });
    await admin.from("availability_windows").insert({ vehicle_id: v.id, start_at: new Date(now).toISOString(), end_at: new Date(now + 180 * 86_400_000).toISOString() });
  }
}

/** Creates or repairs the demo account for `role` and returns its email. Idempotent. */
export async function ensureDemoAccount(admin: Db, role: DemoRole): Promise<string> {
  const userId = await ensureUser(admin, role);
  if (role === "partner") await ensurePartner(admin, userId);
  return DEMO_ACCOUNTS[role].email;
}
