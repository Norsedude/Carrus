import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import { DISPUTE_MESSAGES, checkReason, isChargeKind, type ChargeKind } from "@/server/disputes/rules";

// DisputeService (F8). Like the inspection service, filing takes the
// privileged client and an already-authenticated customer id; the database
// function re-checks ownership, the 7-day window and the reason. Resolving
// runs as the signed-in administrator, whose role the database checks.

type Db = SupabaseClient<Database>;

export type DisputeView = {
  id: string;
  reference: string;
  chargeKind: ChargeKind;
  amountCents: number;
  reason: string;
  status: "under_review" | "resolved";
  decision: "reverse" | "keep" | null;
  decisionReason: string | null;
  decidedAt: string | null;
  createdAt: string;
};

export type FileDisputeResult = { ok: true; reference: string } | { ok: false; message?: string; fieldErrors: Partial<Record<string, string>> };

/** Maps the database's messages to what the form shows; anything else is a generic failure. */
function fileError(message: string): FileDisputeResult {
  if (message.includes("Reservation not found")) return { ok: false, message: "Reservation not found.", fieldErrors: {} };
  if (message.includes("dispute window has ended")) return { ok: false, message: DISPUTE_MESSAGES.windowEnded, fieldErrors: {} };
  if (message.includes("Enter a reason")) return { ok: false, fieldErrors: { reason: DISPUTE_MESSAGES.reason } };
  if (message.includes("under 1,000")) return { ok: false, fieldErrors: { reason: DISPUTE_MESSAGES.reasonTooLong } };
  if (message.includes("already disputed")) return { ok: false, message: DISPUTE_MESSAGES.alreadyDisputed, fieldErrors: {} };
  if (message.includes("Choose a fee")) return { ok: false, fieldErrors: { charge: DISPUTE_MESSAGES.charge } };
  if (message.includes("Only a returned")) return { ok: false, message: "Only a returned reservation can be disputed.", fieldErrors: {} };
  return { ok: false, message: "We could not submit the dispute. Try again.", fieldErrors: {} };
}

/** TC-DS01, TC-DS03, TC-DS04. Nothing is saved unless every check passes. */
export async function fileDispute(admin: Db, customerId: string, bookingId: string, chargeKind: string, rawReason: string): Promise<FileDisputeResult> {
  const fieldErrors: Partial<Record<string, string>> = {};
  if (!isChargeKind(chargeKind)) fieldErrors.charge = DISPUTE_MESSAGES.charge;
  const reason = checkReason(rawReason);
  if (!reason.ok) fieldErrors.reason = reason.message;
  if (Object.keys(fieldErrors).length > 0) return { ok: false, fieldErrors };

  const { data, error } = await admin.rpc("file_dispute", {
    _actor: customerId,
    _booking: bookingId,
    _charge_kind: chargeKind,
    _reason: reason.ok ? reason.reason : "",
  });
  if (error) return fileError(error.message);
  return { ok: true, reference: String((data as { reference?: string } | null)?.reference ?? "") };
}

type DisputeRow = {
  id: string;
  reference: string;
  reason: string;
  status: string;
  decision: string | null;
  decision_reason: string | null;
  decided_at: string | null;
  created_at: string;
  booking_charges: { kind: string; amount_cents: number } | null;
};

const toView = (d: DisputeRow): DisputeView => ({
  id: d.id,
  reference: d.reference,
  chargeKind: (d.booking_charges?.kind ?? "cleaning") as ChargeKind,
  amountCents: d.booking_charges?.amount_cents ?? 0,
  reason: d.reason,
  status: d.status as DisputeView["status"],
  decision: d.decision as DisputeView["decision"],
  decisionReason: d.decision_reason,
  decidedAt: d.decided_at,
  createdAt: d.created_at,
});

const DISPUTE_COLUMNS = "id, reference, reason, status, decision, decision_reason, decided_at, created_at, booking_charges (kind, amount_cents)";

/** A booking's disputes, read with the viewer's client so row-level security applies. */
export async function getDisputes(viewer: Db, bookingId: string): Promise<DisputeView[]> {
  const { data } = await viewer.from("disputes").select(DISPUTE_COLUMNS).eq("booking_id", bookingId).order("created_at");
  return ((data ?? []) as unknown as DisputeRow[]).map(toView);
}

export const hasOpenDispute = (disputes: DisputeView[]) => disputes.some((d) => d.status === "under_review");

export type ResolveResult = { ok: true; reference: string } | { ok: false; message?: string; fieldErrors: Partial<Record<string, string>> };

/** TC-DS02. Runs as the signed-in administrator (their own client); the database checks the role. */
export async function resolveDispute(asAdmin: Db, disputeId: string, decision: string, rawReason: string): Promise<ResolveResult> {
  const fieldErrors: Partial<Record<string, string>> = {};
  if (decision !== "reverse" && decision !== "keep") fieldErrors.decision = DISPUTE_MESSAGES.decision;
  const reason = checkReason(rawReason);
  if (!reason.ok) fieldErrors.reason = reason.message;
  if (Object.keys(fieldErrors).length > 0) return { ok: false, fieldErrors };

  const { data, error } = await asAdmin.rpc("resolve_dispute", { _dispute: disputeId, _decision: decision, _reason: reason.ok ? reason.reason : "" });
  if (error) {
    if (error.message.includes("already resolved")) return { ok: false, message: "This dispute was already resolved.", fieldErrors: {} };
    if (error.message.includes("Only an administrator")) return { ok: false, message: "Only an administrator can resolve disputes.", fieldErrors: {} };
    if (error.message.includes("not found")) return { ok: false, message: "Dispute not found.", fieldErrors: {} };
    return { ok: false, message: "We could not save the decision. Try again.", fieldErrors: {} };
  }
  return { ok: true, reference: String((data as { reference?: string } | null)?.reference ?? "") };
}
