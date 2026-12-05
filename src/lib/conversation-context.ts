import { prepTasks, type DocumentKind } from "@/lib/pickup-tasks";

export type BookingStep = { key: string; title: string; detail: string; status: "action" | "waiting" | "done"; href: string };
export type BookingFacts = { state: string; agreementSigned: boolean; documents: DocumentKind[]; pickupChecked: boolean; disputePending?: boolean };

export function bookingSteps(facts: BookingFacts, viewer: "customer" | "partner", href: string, id: string): BookingStep[] {
  const step = (key: string, title: string, detail: string, status: BookingStep["status"], target = href): BookingStep => ({ key, title, detail, status, href: target });
  if (facts.state === "completed" && facts.disputePending) return [step("dispute", "Dispute under review", "Carrus is reviewing this booking's charge dispute.", "waiting")];
  if (["completed", "cancelled", "declined", "expired", "payment_failed"].includes(facts.state)) return [];
  if (!["pending_partner", "confirmed", "ready_for_pickup", "active"].includes(facts.state)) return [];
  if (viewer === "partner") {
    if (facts.state === "pending_partner") return [step("approve", "Approve or decline this request", "The renter is waiting for your response.", "action")];
    if (facts.state === "active") return [step("return", "Complete the return inspection", "Inspect the vehicle when the renter returns it.", "action", `/partner/reservations/${id}/return`)];
    const paperwork = facts.agreementSigned && facts.documents.includes("drivers_license") && facts.documents.includes("insurance");
    return [
      step("prepare", "Prepare the vehicle", "Confirm that the vehicle is clean and fueled.", facts.state === "ready_for_pickup" ? "done" : "action"),
      step("paperwork", "Renter paperwork", paperwork ? "Agreement and driver documents are on file. Review them before handover." : "Waiting for the renter's agreement and driver documents.", paperwork ? "done" : "waiting"),
      step("handover", "Handover and pickup photos", "The renter completes the condition check before driving away.", facts.pickupChecked ? "done" : "waiting"),
    ];
  }
  if (facts.state === "active") return [step("return", "Arrange your return", "Confirm the return location and time with your host.", "action")];
  const hasDriverDocs = facts.documents.includes("drivers_license") && facts.documents.includes("insurance");
  const steps = prepTasks(facts).map((t): BookingStep => ({ key: t.key, title: t.title,
    detail: t.key === "pickup_photos" && !t.done && !hasDriverDocs ? "Upload your driver documents before starting the pickup check." : t.detail,
    status: t.done ? "done" : t.available && (t.key !== "pickup_photos" || hasDriverDocs) ? "action" : "waiting",
    href: t.key === "pickup_photos" ? `/trips/${id}/pickup-check` : `${href}#get-ready` }));
  if (facts.state === "pending_partner") steps.unshift(step("approval", "Waiting for host approval", "Your host will approve or decline this request.", "waiting"));
  return steps;
}

/** Drafts are suggestions, never messages attributed to a user without sending. */
export function openingReplies(state: string, vehicle: string, reference: string, customerSteps: BookingStep[], hostSteps: BookingStep[]) {
  const customerNeeds = customerSteps.filter((s) => s.status === "action").map((s) => s.title.toLowerCase());
  const hostNeeds = hostSteps.filter((s) => s.status === "action").map((s) => s.title.toLowerCase());
  let customer = `Hi! Thanks for hosting my ${vehicle} booking (${reference}). Let me know if you need anything else.`;
  let partner = `Hi! Thanks for booking the ${vehicle} (${reference}). Let me know if you have any questions.`;
  if (state === "pending_partner") {
    customer = `Hi! I've requested the ${vehicle} (${reference}). Could you confirm whether this booking works for you?`;
    partner = `Hi! Thanks for your request for the ${vehicle} (${reference}). I'll review the booking and get back to you.`;
  } else if (["confirmed", "ready_for_pickup"].includes(state)) {
    customer = `Hi! I'm getting ready for my ${vehicle} booking (${reference}). ${customerNeeds.length ? "I'm working through the required booking steps. " : ""}Could we confirm the pickup details?`;
    partner = `Hi! Thanks for booking the ${vehicle} (${reference}). ${state === "ready_for_pickup" ? "The vehicle is marked ready for pickup. " : "I'll coordinate the vehicle preparation and pickup with you. "}${customerNeeds.length ? "Please check your required steps before pickup. " : ""}Let me know if you have any questions.`;
  } else if (state === "active") {
    customer = `Hi! I'd like to coordinate the return of the ${vehicle} (${reference}). Could we confirm the time and meeting point?`;
    partner = `Hi! I hope the ${vehicle} is working well for you. Let's confirm the return arrangements for ${reference}${hostNeeds.length ? " and complete the return inspection when you arrive" : ""}.`;
  } else if (state === "completed") {
    partner = `Hi! Thanks for booking the ${vehicle} (${reference}). I hope you enjoyed your trip!`;
  } else if (["cancelled", "declined", "expired", "payment_failed"].includes(state)) {
    customer = `Hi! I'm following up on my ${vehicle} booking (${reference}).`;
    partner = `Hi! This ${vehicle} booking (${reference}) is no longer going ahead.`;
  }
  return { customer, partner };
}
