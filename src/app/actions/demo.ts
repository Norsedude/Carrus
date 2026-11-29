"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { allowRequest } from "@/lib/rate-limit";
import { createAdminClient, createClient } from "@/lib/supabase/server";
import { demoAccountsEnabled, demoPassword, ensureDemoAccount, type DemoRole } from "@/server/demo-accounts";

/** One click: make sure the demo account exists, then sign in as it. */
export async function signInAsDemoAction(form: FormData) {
  if (!demoAccountsEnabled()) redirect("/demo");
  const role = (form.get("role") === "partner" ? "partner" : "customer") as DemoRole;
  if (!(await allowRequest("login", `demo-${role}`))) redirect("/demo?error=busy");
  let email: string;
  try {
    email = await ensureDemoAccount(createAdminClient(), role);
  } catch {
    redirect("/demo?error=setup");
  }
  const supabase = await createClient();
  await supabase.auth.signOut();
  const { error } = await supabase.auth.signInWithPassword({ email, password: demoPassword() });
  if (error) redirect("/demo?error=signin");
  revalidatePath("/", "layout");
  redirect(role === "partner" ? "/partner" : "/account");
}
