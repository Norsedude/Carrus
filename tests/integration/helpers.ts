import { config } from "dotenv";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import { zonedLocalToUtc } from "@/lib/time";

config({ path: ".env.local", quiet: true });

const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const publishable = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
const secret = process.env.SUPABASE_SECRET_KEY!;
const options = { auth: { persistSession: false, autoRefreshToken: false } };

export type Db = SupabaseClient<Database>;

/** Privileged client, as used by server services. */
export const admin: Db = createClient<Database>(url, secret, options);

/** Anonymous visitor: publishable key, no session. Subject to RLS. */
export function anon(): Db {
  return createClient<Database>(url, publishable, options);
}

/** A signed-in fixture user. Subject to RLS exactly like the website. */
export async function signIn(name: "test.customer" | "test.customer2" | "test.partner" | "test.partner2" | "test.admin") {
  const client = createClient<Database>(url, publishable, options);
  const { data, error } = await client.auth.signInWithPassword({ email: `${name}@carrus.test`, password: "Test#1234" });
  if (error || !data.user) throw new Error(`sign in ${name}: ${error?.message}`);
  return { client, userId: data.user.id };
}

export const at = (local: string) => zonedLocalToUtc(local, "America/Los_Angeles")!;
export const MATEO = { pickup: at("2026-12-10T10:00"), ret: at("2026-12-13T10:00") };

/** Puts a driver's license and proof of insurance on a user's profile (as the account page does). */
export async function addProfileDocuments(userId: string, kinds: ("drivers_license" | "insurance")[] = ["drivers_license", "insurance"]) {
  for (const kind of kinds) {
    const path = `profiles/${userId}/${kind}-${crypto.randomUUID()}.pdf`;
    const up = await admin.storage.from("renter-documents").upload(path, new TextEncoder().encode("%PDF-1.4 profile doc"), { contentType: "application/pdf" });
    if (up.error) throw new Error(`upload ${kind}: ${up.error.message}`);
    const { error } = await admin.from("profile_documents").upsert({ user_id: userId, kind, storage_path: path, content_type: "application/pdf", size_bytes: 20 }, { onConflict: "user_id,kind" });
    if (error) throw new Error(`profile document ${kind}: ${error.message}`);
  }
}
