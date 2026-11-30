import "server-only";
import type { Db } from "@/server/vehicles/repository";

/**
 * HLR-A-03 transaction report. Payments are simulated, so these figures show
 * what would move through the marketplace; there are no real payouts yet.
 * "Booking value" counts reservations that were paid and not cancelled.
 */

export const PERIODS = [
  { value: "7", label: "Last 7 days" },
  { value: "30", label: "Last 30 days" },
  { value: "90", label: "Last 90 days" },
  { value: "all", label: "All time" },
] as const;
export type Period = (typeof PERIODS)[number]["value"];

const BOOKED = new Set(["confirmed", "ready_for_pickup", "active", "completed"]);

export type LedgerRow = {
  id: string;
  reference: string;
  createdAt: string;
  state: string;
  partnerId: string;
  partnerName: string;
  customer: string;
  totalCents: number;
  feesChargedCents: number;
  feesHeldCents: number;
  feesReversedCents: number;
  cancellationFeeCents: number;
  refundCents: number;
};

export type PartnerSummary = {
  partnerId: string;
  name: string;
  reservations: number;
  bookingValueCents: number;
  feesChargedCents: number;
  feesHeldCents: number;
  cancellationFeesCents: number;
  refundsCents: number;
  /** Booking value + return fees collected + cancellation fees kept. */
  owedCents: number;
};

export type Report = {
  ledger: LedgerRow[];
  partners: PartnerSummary[];
  byState: Record<string, number>;
  totals: { reservations: number; bookingValueCents: number; feesChargedCents: number; feesHeldCents: number; feesReversedCents: number; cancellationFeesCents: number; refundsCents: number; owedCents: number };
};

export async function buildReport(db: Db, period: Period): Promise<Report> {
  let query = db
    .from("bookings")
    .select("id, reference, created_at, state, total_cents, contact_name, cancellation_fee_cents, partner_id, partner:partners (display_name), booking_charges (amount_cents, status), payments (amount_cents, state)")
    .order("created_at", { ascending: false })
    .limit(5000);
  if (period !== "all") query = query.gte("created_at", new Date(Date.now() - Number(period) * 86_400_000).toISOString());
  const { data, error } = await query;
  if (error) throw new Error(error.message);

  type Raw = {
    id: string; reference: string; created_at: string; state: string; total_cents: number; contact_name: string;
    cancellation_fee_cents: number | null; partner_id: string; partner: { display_name: string } | null;
    booking_charges: { amount_cents: number; status: string }[] | null; payments: { amount_cents: number; state: string }[] | null;
  };
  const sum = (xs: { amount_cents: number }[]) => xs.reduce((s, x) => s + x.amount_cents, 0);
  const ledger: LedgerRow[] = ((data ?? []) as unknown as Raw[]).map((b) => {
    const charges = b.booking_charges ?? [];
    return {
      id: b.id,
      reference: b.reference,
      createdAt: b.created_at,
      state: b.state,
      partnerId: b.partner_id,
      partnerName: b.partner?.display_name ?? "Unknown partner",
      customer: b.contact_name,
      totalCents: b.total_cents,
      feesChargedCents: sum(charges.filter((c) => c.status === "charged")),
      feesHeldCents: sum(charges.filter((c) => c.status === "on_hold")),
      feesReversedCents: sum(charges.filter((c) => c.status === "reversed")),
      cancellationFeeCents: b.state === "cancelled" ? (b.cancellation_fee_cents ?? 0) : 0,
      refundCents: sum((b.payments ?? []).filter((p) => p.state === "refunded")),
    };
  });

  const byState: Record<string, number> = {};
  const partners = new Map<string, PartnerSummary>();
  for (const r of ledger) {
    byState[r.state] = (byState[r.state] ?? 0) + 1;
    const p = partners.get(r.partnerId) ?? { partnerId: r.partnerId, name: r.partnerName, reservations: 0, bookingValueCents: 0, feesChargedCents: 0, feesHeldCents: 0, cancellationFeesCents: 0, refundsCents: 0, owedCents: 0 };
    p.reservations++;
    if (BOOKED.has(r.state)) p.bookingValueCents += r.totalCents;
    p.feesChargedCents += r.feesChargedCents;
    p.feesHeldCents += r.feesHeldCents;
    p.cancellationFeesCents += r.cancellationFeeCents;
    p.refundsCents += r.refundCents;
    p.owedCents = p.bookingValueCents + p.feesChargedCents + p.cancellationFeesCents;
    partners.set(r.partnerId, p);
  }
  const list = [...partners.values()].sort((a, b) => b.owedCents - a.owedCents);
  const total = (k: keyof PartnerSummary) => list.reduce((s, p) => s + (p[k] as number), 0);
  return {
    ledger,
    partners: list,
    byState,
    totals: {
      reservations: ledger.length,
      bookingValueCents: total("bookingValueCents"),
      feesChargedCents: total("feesChargedCents"),
      feesHeldCents: total("feesHeldCents"),
      feesReversedCents: ledger.reduce((s, r) => s + r.feesReversedCents, 0),
      cancellationFeesCents: total("cancellationFeesCents"),
      refundsCents: total("refundsCents"),
      owedCents: total("owedCents"),
    },
  };
}

const csvCell = (v: string | number) => {
  const s = String(v);
  // Quote everything; neutralize spreadsheet formulas in text cells.
  const safe = typeof v === "string" && /^[=+\-@]/.test(s) ? `'${s}` : s;
  return `"${safe.replace(/"/g, '""')}"`;
};
const dollars = (cents: number) => (cents / 100).toFixed(2);

export function ledgerCsv(rows: LedgerRow[]): string {
  const head = ["Reservation", "Booked (UTC)", "Status", "Partner", "Customer", "Rental total", "Return fees charged", "Return fees on hold", "Return fees reversed", "Cancellation fee kept", "Refunded"];
  const body = rows.map((r) => [r.reference, r.createdAt, r.state, r.partnerName, r.customer, dollars(r.totalCents), dollars(r.feesChargedCents), dollars(r.feesHeldCents), dollars(r.feesReversedCents), dollars(r.cancellationFeeCents), dollars(r.refundCents)]);
  return [head, ...body].map((row) => row.map(csvCell).join(",")).join("\r\n") + "\r\n";
}
