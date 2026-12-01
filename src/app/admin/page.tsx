import type { Metadata } from "next";
import Link from "next/link";
import { generateDemoReviewDataAction, removeDemoReviewDataAction } from "@/app/actions/admin";
import { AdminResult, StatTile } from "@/components/admin-ui";
import { ListingReviewCard, PENDING_LISTING_COLUMNS, PENDING_PARTNER_COLUMNS, PartnerApplicationCard, type PendingListing, type PendingPartner } from "@/components/admin-review-cards";
import { Notice, PageShell, btnDanger, btnSecondary, cardCls, linkCls } from "@/components/ui";
import { requireRole } from "@/lib/auth/session";
import { getNow } from "@/lib/clock";
import { formatCents } from "@/lib/money";
import { createClient } from "@/lib/supabase/server";
import { formatDateTime } from "@/lib/time";
import { demoAccountsEnabled } from "@/server/demo-accounts";

export const metadata: Metadata = { title: "Administration" };

const TZ = "America/Los_Angeles";
const BOOKED = ["confirmed", "ready_for_pickup", "active", "completed"];

export default async function AdminPage({ searchParams }: { searchParams: Promise<{ result?: string; detail?: string }> }) {
  // Page gate; every action below is also authorized inside the database.
  await requireRole("admin", "/admin");
  const { result, detail } = await searchParams;
  const db = await createClient();
  const count = (q: PromiseLike<{ count: number | null }>) => Promise.resolve(q).then((r) => r.count ?? 0);
  const since = new Date(getNow().getTime() - 30 * 86_400_000).toISOString();
  const [{ data: partners }, { data: listings }, { data: audit }, { data: booked }, { data: fees }, disputes, support, accounts, live, activeTrips, recent] = await Promise.all([
    db.from("partners").select(PENDING_PARTNER_COLUMNS).eq("verification_status", "pending").order("created_at"),
    db.from("vehicles").select(PENDING_LISTING_COLUMNS).eq("lifecycle_status", "pending_review").order("created_at"),
    db.from("audit_events").select("id, action, target_type, reason, created_at").order("id", { ascending: false }).limit(12),
    db.from("bookings").select("total_cents").in("state", BOOKED),
    db.from("booking_charges").select("amount_cents, status"),
    count(db.from("disputes").select("id", { count: "exact", head: true }).eq("status", "under_review")),
    count(db.from("support_requests").select("id", { count: "exact", head: true }).eq("status", "open")),
    count(db.from("profiles").select("id", { count: "exact", head: true })),
    count(db.from("vehicles").select("id", { count: "exact", head: true }).eq("lifecycle_status", "published")),
    count(db.from("bookings").select("id", { count: "exact", head: true }).eq("state", "active")),
    count(db.from("bookings").select("id", { count: "exact", head: true }).gte("created_at", since)),
  ]);
  const gross = (booked ?? []).reduce((s, b) => s + b.total_cents, 0);
  const feesCharged = (fees ?? []).filter((f) => f.status === "charged").reduce((s, f) => s + f.amount_cents, 0);
  const feesHeld = (fees ?? []).filter((f) => f.status === "on_hold").reduce((s, f) => s + f.amount_cents, 0);
  const demo = demoAccountsEnabled();

  return (
    <PageShell wide title="Administration" intro="Everything on Carrus in one place: review queues, disputes, every reservation, partner and account, support requests and the money moving through the marketplace.">
      <div className="space-y-10">
        <AdminResult result={result} detail={detail} />

        <section aria-label="At a glance" className="grid grid-cols-2 gap-3 md:grid-cols-4 2xl:grid-cols-8">
          <StatTile label="Disputes to decide" value={disputes} href="/admin/disputes" hint={feesHeld ? `${formatCents(feesHeld)} in fees on hold` : "No fees on hold"} />
          <StatTile label="Partner applications" value={partners?.length ?? 0} href="/admin/partners?status=pending" />
          <StatTile label="Listings to review" value={listings?.length ?? 0} href="/admin/listings?status=pending_review" />
          <StatTile label="Open support tickets" value={support} href="/admin/support" />
          <StatTile label="Live listings" value={live} href="/admin/listings?status=published" />
          <StatTile label="Trips on the road" value={activeTrips} href="/admin/reservations?state=active" hint={`${recent} booked in the last 30 days`} />
          <StatTile label="Booking value" value={formatCents(gross)} href="/admin/reports" hint={`plus ${formatCents(feesCharged)} in return fees`} />
          <StatTile label="Accounts" value={accounts} href="/admin/accounts" />
        </section>

        <div className="grid gap-10 xl:grid-cols-2">
          <section aria-labelledby="partners-heading" className="min-w-0">
            <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
              <h2 id="partners-heading" className="text-2xl text-gray-900">Partner applications awaiting review ({partners?.length ?? 0})</h2>
              <Link href="/admin/partners" className={`${linkCls} text-sm`}>All partners</Link>
            </div>
            {partners?.length ? (
              <ul className="space-y-3">
                {(partners as unknown as PendingPartner[]).map((p) => <PartnerApplicationCard key={p.id} p={p} />)}
              </ul>
            ) : (
              <p className={`${cardCls} p-4 text-sm text-gray-700`}>No applications are waiting.</p>
            )}
          </section>

          <section aria-labelledby="listings-heading" className="min-w-0">
            <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
              <h2 id="listings-heading" className="text-2xl text-gray-900">Listings awaiting review ({listings?.length ?? 0})</h2>
              <Link href="/admin/listings" className={`${linkCls} text-sm`}>All listings</Link>
            </div>
            {listings?.length ? (
              <ul className="space-y-3">
                {(listings as unknown as PendingListing[]).map((v) => <ListingReviewCard key={v.id} v={v} />)}
              </ul>
            ) : (
              <p className={`${cardCls} p-4 text-sm text-gray-700`}>No listings are waiting.</p>
            )}
          </section>
        </div>

        <div className="grid gap-10 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <section aria-labelledby="audit-heading" className="min-w-0">
            <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
              <h2 id="audit-heading" className="text-2xl text-gray-900">Recent activity</h2>
              <Link href="/admin/audit" className={`${linkCls} text-sm`}>Full audit log</Link>
            </div>
            {audit?.length ? (
              <ul className={`${cardCls} divide-y divide-gray-100 text-sm text-gray-700`}>
                {audit.map((a) => (
                  <li key={a.id} className="flex flex-wrap justify-between gap-2 px-4 py-2.5">
                    <span className="min-w-0 break-words">
                      <span className="font-medium text-gray-900">{a.action}</span> on {a.target_type}
                      {a.reason ? `: ${a.reason}` : ""}
                    </span>
                    <span className="shrink-0 text-gray-600">{formatDateTime(a.created_at, TZ)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className={`${cardCls} p-4 text-sm text-gray-700`}>No events recorded yet.</p>
            )}
          </section>

          <section aria-labelledby="demo-heading" className={`${cardCls} h-fit p-5 text-sm text-gray-700`}>
            <h2 id="demo-heading" className="text-2xl text-gray-900">Demo review data</h2>
            {demo ? (
              <>
                <p className="mt-2 leading-relaxed">
                  Fills the queues with fictional records for class demos: 6 partner applications (fleets and individual hosts), 9 listings from 4 verified hosts, and 7 fee disputes on recently returned trips. Disputes are filed through the normal rules, so each one notifies every administrator.
                </p>
                <div className="mt-4 flex flex-wrap gap-2">
                  <form action={generateDemoReviewDataAction}>
                    <input type="hidden" name="back" value="/admin" />
                    <button type="submit" className={btnSecondary} data-testid="generate-demo-data">Generate demo data</button>
                  </form>
                  <form action={removeDemoReviewDataAction}>
                    <input type="hidden" name="back" value="/admin" />
                    <button type="submit" className={btnDanger}>Remove demo data</button>
                  </form>
                </div>
                <p className="mt-3 text-xs text-gray-600">Removal deletes only these fictional people and anything booked on their listings.</p>
                <p className="mt-2 text-xs text-gray-600">
                  Photos: car photos from Carrus and Wikimedia Commons (credited in each listing). Inspection photos via Wikimedia Commons: fuel gauges by Tony Webster (CC BY 2.0) and Icomparioimages (CC BY-SA 4.0); seats by Yinan Chen (public domain).
                </p>
              </>
            ) : (
              <Notice tone="info">Demo data is turned off on this site. Set DEMO_ACCOUNTS=true in the hosting settings to use it.</Notice>
            )}
          </section>
        </div>

        <Notice title="Still to come">
          Payments and refunds are simulated, so there are no real partner payouts yet. Administrator multi-factor sign-in must be set up before any public use.
        </Notice>
      </div>
    </PageShell>
  );
}
