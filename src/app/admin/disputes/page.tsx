import type { Metadata } from "next";
import Link from "next/link";
import { PageShell, cardCls } from "@/components/ui";
import { requireRole } from "@/lib/auth/session";
import { formatCents } from "@/lib/money";
import { createClient } from "@/lib/supabase/server";
import { formatDateTime } from "@/lib/time";

export const metadata: Metadata = { title: "Disputes" };

const TZ = "America/Los_Angeles";
const KIND_LABEL: Record<string, string> = { fuel: "Fuel fee", cleaning: "Cleaning fee" };

type Row = {
  id: string;
  reference: string;
  status: string;
  decision: string | null;
  created_at: string;
  decided_at: string | null;
  reason: string;
  booking_charges: { kind: string; amount_cents: number } | null;
  bookings: { reference: string; contact_name: string } | null;
};

/** F8 / TC-DS02 step 2: open disputes first, then the most recent decisions. */
export default async function DisputesPage() {
  await requireRole("admin", "/admin/disputes");
  const db = await createClient();
  const columns = "id, reference, status, decision, reason, created_at, decided_at, booking_charges (kind, amount_cents), bookings (reference, contact_name)";
  const [{ data: open }, { data: resolved }] = await Promise.all([
    db.from("disputes").select(columns).eq("status", "under_review").order("created_at"),
    db.from("disputes").select(columns).eq("status", "resolved").order("decided_at", { ascending: false }).limit(20),
  ]);

  const list = (rows: Row[], empty: string) =>
    rows.length === 0 ? (
      <p className={`${cardCls} p-4 text-sm text-gray-700`}>{empty}</p>
    ) : (
      <ul className="space-y-3">
        {rows.map((d) => (
          <li key={d.id} className={`${cardCls} flex flex-wrap items-start justify-between gap-3 p-4 text-sm text-gray-700`} data-testid="dispute-row" data-reference={d.reference}>
            <span className="min-w-0 flex-1">
              <Link href={`/admin/disputes/${d.id}`} className="text-base font-semibold text-gray-900 underline-offset-2 hover:underline">#{d.reference}</Link>
              {" "}on {d.bookings?.reference} · {d.bookings?.contact_name || "Customer"} · {KIND_LABEL[d.booking_charges?.kind ?? ""] ?? "Fee"}{" "}
              {formatCents(d.booking_charges?.amount_cents ?? 0)}
              <span className="mt-1 line-clamp-2 block text-gray-600">&ldquo;{d.reason}&rdquo;</span>
            </span>
            <span className="shrink-0 text-gray-600">
              {d.status === "under_review"
                ? `Filed ${formatDateTime(d.created_at, TZ)}`
                : `${d.decision === "reverse" ? "Reversed" : "Kept"} ${d.decided_at ? formatDateTime(d.decided_at, TZ) : ""}`}
            </span>
          </li>
        ))}
      </ul>
    );

  return (
    <PageShell wide title="Disputes" intro="Customers can dispute a return fee within 7 days. Review the pickup and return records, then reverse or keep the charge.">
      <div className="grid gap-10 xl:grid-cols-2">
        <section aria-labelledby="open-heading" className="min-w-0">
          <h2 id="open-heading" className="mb-3 text-lg font-semibold text-gray-900">Under review ({open?.length ?? 0})</h2>
          {list((open ?? []) as unknown as Row[], "No disputes are waiting.")}
        </section>
        <section aria-labelledby="resolved-heading" className="min-w-0">
          <h2 id="resolved-heading" className="mb-3 text-lg font-semibold text-gray-900">Recently resolved</h2>
          {list((resolved ?? []) as unknown as Row[], "No disputes have been resolved yet.")}
        </section>
      </div>
    </PageShell>
  );
}
