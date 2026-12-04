"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { FormState } from "@/app/actions/auth";
import { getSessionUser } from "@/lib/auth/session";
import { parseDollarsToCents } from "@/lib/money";
import { createClient } from "@/lib/supabase/server";
import { zonedLocalToUtc } from "@/lib/time";
import { KNOWN_LOCATIONS } from "@/server/search/location";
import { VEHICLE_TYPES } from "@/server/search/types";
import { isFuelType } from "@/lib/fuel";

const text = (form: FormData, key: string) => String(form.get(key) ?? "").trim();

export async function applyToFleetAction(_prev: FormState, form: FormData): Promise<FormState> {
  const user = await getSessionUser();
  if (!user) redirect("/login?next=/join-the-fleet");
  const values = {
    kind: text(form, "kind"),
    displayName: text(form, "displayName"),
    contactEmail: text(form, "contactEmail"),
    contactPhone: text(form, "contactPhone"),
    fleetSize: text(form, "fleetSize"),
    notes: text(form, "notes"),
  };
  const parsed = z
    .object({
      kind: z.enum(["individual", "company"], "Choose individual or company"),
      displayName: z.string().min(2, "Enter the name customers will see").max(80, "Name is too long"),
      contactEmail: z.email("Enter a valid contact email"),
      contactPhone: z.string().regex(/^$|^[0-9+() .-]{7,20}$/, "Enter a phone number, for example 408-555-0101"),
      fleetSize: z.string().regex(/^\d{1,5}$/, "Enter how many vehicles you plan to list").refine((s) => Number(s) >= 1, "Enter at least 1"),
      notes: z.string().max(2000, "Notes are too long"),
    })
    .safeParse(values);
  if (!parsed.success) {
    const fieldErrors: FormState["fieldErrors"] = {};
    for (const issue of parsed.error.issues) fieldErrors[String(issue.path[0])] ??= issue.message;
    return { fieldErrors, values };
  }
  const supabase = await createClient();
  // Creates a pending application only. It grants no partner privileges.
  const { error } = await supabase.rpc("submit_partner_application", {
    _kind: parsed.data.kind,
    _display_name: parsed.data.displayName,
    _contact_email: parsed.data.contactEmail,
    _contact_phone: parsed.data.contactPhone,
    _fleet_size: Number(parsed.data.fleetSize),
    _notes: parsed.data.notes,
  });
  if (error) {
    return {
      tone: "error",
      message: error.code === "23505" ? "You have already applied with this account." : "We could not submit your application. Try again.",
      fieldErrors: {},
      values,
    };
  }
  revalidatePath("/join-the-fleet");
  redirect("/join-the-fleet?submitted=1");
}

const INTENTS = ["draft", "submit", "save", "pause", "resume", "archive"] as const;
const MAX_WINDOWS = 12;
/** The database stores daily rates as 32-bit cents; this keeps well inside that. */
const MAX_DAILY_RATE_CENTS = 1_000_000_000;
type Intent = (typeof INTENTS)[number];

/** Create or edit a listing as its owner. RLS and the listing trigger enforce ownership and review rules. */
export type VehicleFormState = FormState & { vehicleId?: string; intent?: string };

export async function saveVehicleAction(_prev: VehicleFormState, form: FormData): Promise<VehicleFormState> {
  const user = await getSessionUser();
  if (!user) redirect("/login?next=/partner");
  const supabase = await createClient();
  const { data: partner } = await supabase.from("partners").select("id, verification_status").eq("owner_user_id", user.id).maybeSingle();
  if (!partner || partner.verification_status !== "verified") redirect("/join-the-fleet");

  const vehicleId = text(form, "vehicleId");
  const intent = (INTENTS as readonly string[]).includes(text(form, "intent")) ? (text(form, "intent") as Intent) : "draft";
  const values: Record<string, string> = {};
  for (const key of ["make", "model", "year", "color", "vehicleType", "seats", "transmission", "fuelType", "description", "pickupInstructions", "locationId", "dailyRate", "bookingMode"]) {
    values[key] = text(form, key);
  }
  // Availability: one or more windows ("availableFrom"/"availableUntil" pairs).
  const froms = form.getAll("availableFrom").map((v) => String(v).trim());
  const untils = form.getAll("availableUntil").map((v) => String(v).trim());
  const pairs = froms.map((f, i) => [f, untils[i] ?? ""] as const).filter(([f, u], i) => i === 0 || f || u);
  values.availableFrom = pairs[0]?.[0] ?? "";
  values.availableUntil = pairs[0]?.[1] ?? "";
  values.windows = JSON.stringify(pairs.slice(1));

  const fieldErrors: FormState["fieldErrors"] = {};
  if (!values.make) fieldErrors.make = "Enter the make";
  if (!values.model) fieldErrors.model = "Enter the model";
  const year = /^\d{4}$/.test(values.year) ? Number(values.year) : NaN;
  if (!(year >= 1980 && year <= 2100)) fieldErrors.year = "Enter a four-digit model year";
  if (!(VEHICLE_TYPES as readonly string[]).includes(values.vehicleType)) fieldErrors.vehicleType = "Choose a vehicle type";
  if (!isFuelType(values.fuelType)) fieldErrors.fuelType = "Choose gas, hybrid or electric";
  const seats = /^\d{1,2}$/.test(values.seats) ? Number(values.seats) : NaN;
  if (!(seats >= 1 && seats <= 15)) fieldErrors.seats = "Enter a whole number from 1 to 15";
  const location = KNOWN_LOCATIONS.find((l) => l.id === values.locationId);
  if (!location) fieldErrors.locationId = "Choose a pickup location";
  // TC-P03 / TC-P04: missing and negative daily rates are rejected.
  const rateCents = parseDollarsToCents(values.dailyRate);
  if (!values.dailyRate) fieldErrors.dailyRate = "Enter a daily rate";
  else if (rateCents === null || rateCents <= 0) fieldErrors.dailyRate = "Daily rate must be a positive dollar amount";
  else if (rateCents > MAX_DAILY_RATE_CENTS) fieldErrors.dailyRate = "Daily rate must be $10,000,000.00 or less";
  const tz = location?.timeZone ?? "America/Los_Angeles";
  const windows: { start: Date; end: Date }[] = [];
  if (pairs.length > MAX_WINDOWS) fieldErrors.windows = `Add at most ${MAX_WINDOWS} availability windows`;
  pairs.forEach(([f, u], i) => {
    const from = f ? zonedLocalToUtc(f, tz) : null;
    const until = u ? zonedLocalToUtc(u, tz) : null;
    const fromKey = i === 0 ? "availableFrom" : "windows";
    const untilKey = i === 0 ? "availableUntil" : "windows";
    if (!from) fieldErrors[fromKey] ??= i === 0 ? "Enter when the vehicle becomes available" : `Window ${i + 1}: enter a start`;
    if (!until) fieldErrors[untilKey] ??= i === 0 ? "Enter when availability ends" : `Window ${i + 1}: enter an end`;
    if (from && until && until.getTime() <= from.getTime()) fieldErrors[untilKey] ??= i === 0 ? "Availability must end after it starts" : `Window ${i + 1}: must end after it starts`;
    if (from && until && until > from) windows.push({ start: from, end: until });
  });
  const bookingMode = values.bookingMode === "request" ? "request" : "instant";
  if (Object.keys(fieldErrors).length > 0 || !location || windows.length === 0 || rateCents === null) {
    return { tone: "error", message: "Fix the highlighted fields. Nothing was saved.", fieldErrors, values };
  }

  const fields = {
    make: values.make,
    model: values.model,
    year,
    color: values.color,
    vehicle_type: values.vehicleType,
    seats,
    transmission: values.transmission === "Manual" ? "Manual" : "Automatic",
    fuel_type: isFuelType(values.fuelType) ? values.fuelType : "gas",
    description: values.description,
    pickup_instructions: values.pickupInstructions.slice(0, 1000) || null,
    location_label: location.label,
    latitude: location.coordinates.lat,
    longitude: location.coordinates.lng,
    time_zone: location.timeZone,
    daily_rate_cents: rateCents,
    booking_mode: bookingMode,
  };

  let id = vehicleId;
  if (!id) {
    const [{ data: provider }, { data: policy }] = await Promise.all([
      supabase.from("providers").select("id").eq("adapter_key", "carrus").single(),
      supabase.from("pricing_policies").select("id").eq("key", "flat-fees").eq("version", 1).single(),
    ]);
    if (!provider || !policy) return { tone: "error", message: "Listing setup data is missing. Contact an administrator.", fieldErrors: {}, values };
    const { data, error } = await supabase
      .from("vehicles")
      .insert({
        ...fields,
        public_code: `CR-${randomBytes(4).toString("hex").toUpperCase()}`,
        partner_id: partner.id,
        provider_id: provider.id,
        pricing_policy_id: policy.id,
        lifecycle_status: intent === "submit" ? "pending_review" : "draft",
      })
      .select("id")
      .single();
    if (error || !data) return { tone: "error", message: "We could not save this listing. Try again.", fieldErrors: {}, values };
    id = data.id;
  } else {
    const { data: current } = await supabase.from("vehicles").select("lifecycle_status, approved_at").eq("id", id).eq("partner_id", partner.id).maybeSingle();
    if (!current) return { tone: "error", message: "That listing was not found in your fleet.", fieldErrors: {}, values };
    let status = current.lifecycle_status;
    if (intent === "submit" && (status === "draft" || status === "paused") && !current.approved_at) status = "pending_review";
    if (intent === "pause" && status === "published") status = "paused";
    if (intent === "resume" && (status === "paused" || status === "archived") && current.approved_at) status = "published";
    if (intent === "submit" && status === "archived" && !current.approved_at) status = "pending_review";
    if (intent === "archive") status = "archived";
    const { data, error } = await supabase.from("vehicles").update({ ...fields, lifecycle_status: status }).eq("id", id).select("id");
    if (error || !data?.length) return { tone: "error", message: "We could not save this listing. Try again.", fieldErrors: {}, values };
  }

  // Replace the listing's availability windows with the submitted set.
  await supabase.from("availability_windows").delete().eq("vehicle_id", id);
  const { error: windowError } = await supabase
    .from("availability_windows")
    .insert(windows.map((w) => ({ vehicle_id: id, start_at: w.start.toISOString(), end_at: w.end.toISOString() })));
  if (windowError) return { tone: "error", message: "The listing was saved, but its availability could not be saved. Try again.", fieldErrors: {}, values };

  revalidatePath("/partner");
  revalidatePath(`/vehicles/${id}`);
  // The listing editor uploads queued photos and documents next, then moves on itself.
  if (form.get("stay") === "1") return { tone: "success", message: "Saved.", fieldErrors: {}, values, vehicleId: id, intent };
  redirect(`/partner?saved=${intent}`);
}

/** Review forms live on the admin overview and on the Partners and Listings pages. */
const adminBack = (form: FormData) => (["/admin/partners", "/admin/listings"].includes(text(form, "back")) ? text(form, "back") : "/admin");

export async function reviewPartnerAction(form: FormData) {
  const supabase = await createClient();
  // The database function checks the admin role; a non-admin call fails there.
  const { error } = await supabase.rpc("review_partner", {
    _partner: text(form, "partnerId"),
    _approve: text(form, "decision") === "approve",
    _reason: text(form, "reason"),
  });
  revalidatePath("/admin", "layout");
  redirect(`${adminBack(form)}?result=${error ? "error" : "partner"}${error ? `&detail=${encodeURIComponent(error.message)}` : ""}`);
}

export async function reviewListingAction(form: FormData) {
  const supabase = await createClient();
  const { error } = await supabase.rpc("review_listing", {
    _vehicle: text(form, "vehicleId"),
    _approve: text(form, "decision") === "approve",
    _reason: text(form, "reason"),
  });
  revalidatePath("/admin", "layout");
  redirect(`${adminBack(form)}?result=${error ? "error" : "listing"}${error ? `&detail=${encodeURIComponent(error.message)}` : ""}`);
}
