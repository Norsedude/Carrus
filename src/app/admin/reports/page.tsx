import type { Metadata } from "next";
import Link from "next/link";
import { Download } from "lucide-react";
import { AdminTable, FilterChips, StatTile, tdCls } from "@/components/admin-ui";
import { PageShell, btnSecondary, cardCls, linkCls, stateLabel } from "@/components/ui";
import { requireRole } from "@/lib/auth/session";
import { formatCents } from "@/lib/money";
import { createClient } from "@/lib/supabase/server";
import { PERIODS, buildReport, type Period } from "@/server/admin/reports";

export const metadata: Metadata = { title: "Reports" };

/** HLR-A-03: what moved through Carrus, and what each partner would be paid. */
export default async function AdminReportsPage({ searchParams }: { searchParams: Promise<{ period?: string }> }) {
  await requireRole("admin", "/admin/reports");
  const { period: raw = "30" } = await searchParams;
  const period = (PERIODS.some((p) => p.value === raw) ? raw : "30") as Period;
  const { totals, partners, byState } = await buildReport(await createClient(), period);
  const states = Object.entries(byState).sort((a, b) => b[1] - a[1]);

  return (
    <PageShell wide title="Reports" intro="Reservations, fees and refunds by the date each reservation was booked. Payments are simulated, so the partner totals show what would be paid out; no money moves yet.">
      <div className="space-y-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <FilterChips base="/admin/reports" param="period" current={period} options={PERIODS.map((p) => ({ value: p.value, label: p.label }))} />
          <a href={`/admin/reports/export?period=${period}`} className={btnSecondary} download>
            <Download className="size-4" aria-hidden /> Download CSV
          </a>
        </div>

        <section aria-label="Totals" className="grid grid-cols-2 gap-3 md:grid-cols-4 2xl:grid-cols-8">
          <StatTile label="Reservations" value={totals.reservations} />
          <StatTile label="Booking value" value={formatCents(totals.bookingValueCents)} hint="Paid, not cancelled" />
          <StatTile label="Return fees collected" value={formatCents(totals.feesChargedCents)} />
          <StatTile label="Fees on hold" value={formatCents(totals.feesHeldCents)} hint="Disputes under review" href="/admin/disputes" />
          <StatTile label="Fees reversed" value={formatCents(totals.feesReversedCents)} hint="Disputes decided for the customer" />
          <StatTile label="Cancellation fees kept" value={formatCents(totals.cancellationFeesCents)} />
          <StatTile label="Refunds issued" value={formatCents(totals.refundsCents)} />
          <StatTile label="Owed to partners" value={formatCents(totals.owedCents)} hint="Simulated payouts" />
        </section>

        <div className="grid gap-8 xl:grid-cols-[minmax(0,3fr)_minmax(0,1fr)]">
          <section aria-labelledby="payouts-heading" className="min-w-0">
            <h2 id="payouts-heading" className="mb-3 text-2xl text-gray-900">Partner payouts</h2>
            <AdminTable head={["Partner", "Reservations", "Booking value", "Return fees", "On hold", "Cancellation fees", "Refunds", "Owed"]} empty={partners.length === 0 && "No reservations in this period."}>
              {partners.map((p) => (
                <tr key={p.partnerId} data-testid="payout-row">
                  <td className={tdCls}><Link href={`/admin/reservations?partner=${p.partnerId}`} className={linkCls}>{p.name}</Link></td>
                  <td className={`${tdCls} tabular-nums`}>{p.reservations}</td>
                  <td className={`${tdCls} tabular-nums`}>{formatCents(p.bookingValueCents)}</td>
                  <td className={`${tdCls} tabular-nums`}>{formatCents(p.feesChargedCents)}</td>
                  <td className={`${tdCls} tabular-nums`}>{formatCents(p.feesHeldCents)}</td>
                  <td className={`${tdCls} tabular-nums`}>{formatCents(p.cancellationFeesCents)}</td>
                  <td className={`${tdCls} tabular-nums`}>{formatCents(p.refundsCents)}</td>
                  <td className={`${tdCls} font-semibold tabular-nums text-gray-900`}>{formatCents(p.owedCents)}</td>
                </tr>
              ))}
            </AdminTable>
            <p className="mt-2 text-xs text-gray-600">Owed = booking value of paid, not cancelled reservations + return fees collected + cancellation fees kept. Fees on hold are paid only if the dispute keeps them. No platform commission is set yet.</p>
          </section>

          <section aria-labelledby="states-heading" className="min-w-0">
            <h2 id="states-heading" className="mb-3 text-2xl text-gray-900">By status</h2>
            {states.length ? (
              <ul className={`${cardCls} divide-y divide-gray-100 text-sm text-gray-700`}>
                {states.map(([state, n]) => (
                  <li key={state} className="flex justify-between gap-2 px-4 py-2.5">
                    <Link href={`/admin/reservations?state=${state}`} className={linkCls}>{stateLabel(state)}</Link>
                    <span className="tabular-nums">{n}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className={`${cardCls} p-4 text-sm text-gray-700`}>No reservations in this period.</p>
            )}
          </section>
        </div>
      </div>
    </PageShell>
  );
}
