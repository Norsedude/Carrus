import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import { DOCUMENT_KINDS, type DocumentKind } from "@/lib/pickup-tasks";
import { bookingSteps, openingReplies } from "@/lib/conversation-context";
import type { VehicleSnapshot } from "@/server/booking/service";

/** The caller must authorize this booking before loading its context. */
export async function loadBookingContext(admin: SupabaseClient<Database>, id: string, viewer: "customer" | "partner", reservationHref: string, actorId: string) {
  const { data: b, error } = await admin.from("bookings").select("*").eq("id", id).single();
  if (error || !b) throw new Error("Unable to load booking details.");
  const [agreement, ownDocs, profileDocs, pickup, customerSent, hostSent, updates, disputes] = await Promise.all([
    admin.from("rental_agreements").select("booking_id").eq("booking_id", id).maybeSingle(),
    admin.from("renter_documents").select("kind").eq("booking_id", id),
    admin.from("profile_documents").select("kind").eq("user_id", b.customer_id),
    admin.from("inspections").select("id").eq("booking_id", id).eq("stage", "pickup").maybeSingle(),
    admin.from("booking_messages").select("id", { count: "exact", head: true }).eq("booking_id", id).eq("sender_role", "customer"),
    admin.from("booking_messages").select("id", { count: "exact", head: true }).eq("booking_id", id).eq("sender_role", "partner"),
    admin.from("notifications").select("id, kind, title, body, link, read_at, created_at").eq("booking_id", id).eq("user_id", actorId).order("created_at", { ascending: false }).limit(50),
    admin.from("disputes").select("id", { count: "exact", head: true }).eq("booking_id", id).eq("status", "under_review"),
  ]);
  if ([agreement, ownDocs, profileDocs, pickup, customerSent, hostSent, updates, disputes].some((r) => r.error)) throw new Error("Unable to load booking steps.");
  const documents = [...new Set([...(ownDocs.data ?? []), ...(profileDocs.data ?? [])].map((d) => d.kind))].filter((k): k is DocumentKind => (DOCUMENT_KINDS as readonly string[]).includes(k));
  const facts = { state: b.state, agreementSigned: !!agreement.data, documents, pickupChecked: !!pickup.data, disputePending: (disputes.count ?? 0) > 0 };
  const customerSteps = bookingSteps(facts, "customer", viewer === "customer" ? reservationHref : `/trips/${id}`, id);
  const hostSteps = bookingSteps(facts, "partner", `/partner/reservations/${id}`, id);
  const v = b.vehicle_snapshot as unknown as VehicleSnapshot;
  const greetings = openingReplies(b.state, `${v.make} ${v.model}`, b.reference, customerSteps, hostSteps);
  return {
    booking: { id, reference: b.reference, state: b.state, vehicle: `${v.year} ${v.make} ${v.model}`, pickupAt: b.pickup_at, returnAt: b.return_at, location: v.locationLabel, timeZone: v.timeZone },
    steps: viewer === "customer" ? customerSteps : hostSteps,
    openings: ([ ["customer", customerSent.count], ["partner", hostSent.count] ] as const)
      .filter(([, count]) => count === 0).map(([role]) => ({ role, body: greetings[role] })),
    updates: updates.data ?? [],
  };
}

export type BookingContext = Awaited<ReturnType<typeof loadBookingContext>>;
