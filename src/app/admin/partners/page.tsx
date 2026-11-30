import type { Metadata } from "next";
import Link from "next/link";
import { setPartnerStatusAction } from "@/app/actions/admin";
import { PENDING_PARTNER_COLUMNS, PartnerApplicationCard, type PendingPartner } from "@/components/admin-review-cards";
import { ActionForm, AdminResult, AdminTable, FilterChips, SearchBox, tdCls } from "@/components/admin-ui";
import { Badge, PageShell, StateBadge, linkCls } from "@/components/ui";
import { requireRole } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { formatDateTime } from "@/lib/time";

export const metadata: Metadata = { title: "Partners" };

const TZ = "America/Los_Angeles";
const STATUSES = [
  { value: "", label: "All" },
  { value: "pending", label: "Awaiting review" },
  { value: "verified", label: "Verified" },
  { value: "suspended", label: "Suspended" },
  { value: "rejected", label: "Not approved" },
];

type Row = {
  id: string;
  display_name: string;
  kind: string;
  verification_status: string;
  created_at: string;
  partner_applications: { contact_email: string; contact_phone: string | null; fleet_size: number; decision_reason: string | null } | { contact_email: string; contact_phone: string | null; fleet_size: number; decision_reason: string | null }[] | null;
};

/** HLR-A-01, HLR-A-02: every partner, with review for new ones and suspension for the rest. */
export default async function AdminPartnersPage({ searchParams }: { searchParams: Promise<{ status?: string; q?: string; result?: string; detail?: string }> }) {
  await requireRole("admin", "/admin/partners");
  const { status = "", q = "", result, detail } = await searchParams;
  const filter = STATUSES.some((s) => s.value === status) ? status : "";
  const db = await createClient();
  let query = db.from("partners").select("id, display_name, kind, verification_status, created_at, partner_applications (contact_email, contact_phone, fleet_size, decision_reason)").order("created_at", { ascending: false }).limit(200);
  if (filter && filter !== "pending") query = query.eq("verification_status", filter);
  if (q) query = query.ilike("display_name", `%${q.replace(/[%_,()]/g, " ")}%`);
  const [{ data: rows }, { data: pending }, { data: all }, { data: vehicles }, { data: bookings }] = await Promise.all([
    query,
    db.from("partners").select(PENDING_PARTNER_COLUMNS).eq("verification_status", "pending").order("created_at"),
    db.from("partners").select("verification_status"),
    db.from("vehicles").select("partner_id, lifecycle_status"),
    db.from("bookings").select("partner_id"),
  ]);
  const tally = (s: string) => (all ?? []).filter((p) => !s || p.verification_status === s).length;
  const listingsBy = new Map<string, { live: number; total: number }>();
  for (const v of vehicles ?? []) {
    const t = listingsBy.get(v.partner_id) ?? { live: 0, total: 0 };
    t.total++;
    if (v.lifecycle_status === "published") t.live++;
    listingsBy.set(v.partner_id, t);
  }
  const tripsBy = new Map<string, number>();
  for (const b of bookings ?? []) tripsBy.set(b.partner_id, (tripsBy.get(b.partner_id) ?? 0) + 1);
  const back = `/admin/partners${filter ? `?status=${filter}` : ""}`;
  const list = ((rows ?? []) as unknown as Row[]).filter((p) => p.verification_status !== "pending");

  return (
    <PageShell wide title="Partners" intro="Verify new rental partners, and suspend a partner whose listings should leave search. Suspending hides every listing they have until you reinstate them.">
      <div className="space-y-6">
        <AdminResult result={result} detail={detail} />
        <div className="flex flex-wrap items-center justify-between gap-4">
          <FilterChips base="/admin/partners" param="status" current={filter} keep={{ q }} options={STATUSES.map((s) => ({ ...s, count: tally(s.value) }))} />
          <SearchBox base="/admin/partners" q={q} placeholder="Search partners by name" keep={{ status: filter }} />
        </div>

        {(filter === "" || filter === "pending") && (pending?.length ?? 0) > 0 && !q && (
          <section aria-labelledby="pending-heading">
            <h2 id="pending-heading" className="mb-3 text-2xl text-gray-900">Awaiting review ({pending!.length})</h2>
            <ul className="grid gap-3 xl:grid-cols-2">
              {(pending as unknown as PendingPartner[]).map((p) => <PartnerApplicationCard key={p.id} p={p} back="/admin/partners" />)}
            </ul>
          </section>
        )}

        {filter !== "pending" && (
          <section aria-labelledby="all-heading">
            <h2 id="all-heading" className="mb-3 text-2xl text-gray-900">{filter ? STATUSES.find((s) => s.value === filter)!.label : "Reviewed partners"} ({list.length})</h2>
            <AdminTable head={["Partner", "Status", "Contact", "Listings", "Reservations", "Joined", "Actions"]} empty={list.length === 0 && (q ? `No partners match “${q}”.` : "No partners here.")}>
              {list.map((p) => {
                const app = Array.isArray(p.partner_applications) ? p.partner_applications[0] : p.partner_applications;
                const l = listingsBy.get(p.id) ?? { live: 0, total: 0 };
                return (
                  <tr key={p.id} data-testid="partner-row" data-name={p.display_name}>
                    <td className={tdCls}>
                      <p className="font-medium text-gray-900">{p.display_name}</p>
                      <Badge tone={p.kind === "company" ? "blue" : "neutral"}>{p.kind === "company" ? "Fleet company" : "Individual host"}</Badge>
                    </td>
                    <td className={tdCls}>
                      <StateBadge state={p.verification_status} />
                      {p.verification_status === "rejected" && app?.decision_reason && <p className="mt-1 text-xs text-gray-600">{app.decision_reason}</p>}
                    </td>
                    <td className={`${tdCls} break-words`}>{app?.contact_email ?? "—"}{app?.contact_phone ? <><br />{app.contact_phone}</> : null}</td>
                    <td className={tdCls}>
                      <Link href={`/admin/listings?partner=${p.id}`} className={linkCls}>{l.live} live</Link> of {l.total}
                    </td>
                    <td className={tdCls}>
                      <Link href={`/admin/reservations?partner=${p.id}`} className={linkCls}>{tripsBy.get(p.id) ?? 0}</Link>
                    </td>
                    <td className={`${tdCls} whitespace-nowrap`}>{formatDateTime(p.created_at, TZ)}</td>
                    <td className={`${tdCls} min-w-64`}>
                      {p.verification_status === "verified" && (
                        <ActionForm action={setPartnerStatusAction} hidden={{ partnerId: p.id, status: "suspended" }} back={back} label="Suspend" tone="danger" reason="required" />
                      )}
                      {p.verification_status === "suspended" && (
                        <ActionForm action={setPartnerStatusAction} hidden={{ partnerId: p.id, status: "verified" }} back={back} label="Reinstate" tone="primary" reason="optional" />
                      )}
                    </td>
                  </tr>
                );
              })}
            </AdminTable>
          </section>
        )}
      </div>
    </PageShell>
  );
}
