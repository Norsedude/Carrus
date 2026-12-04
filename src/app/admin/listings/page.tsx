import type { Metadata } from "next";
import Link from "next/link";
import { setListingStatusAction } from "@/app/actions/admin";
import { ListingReviewCard, PENDING_LISTING_COLUMNS, type PendingListing } from "@/components/admin-review-cards";
import { ActionForm, AdminResult, AdminTable, FilterChips, ListingThumb, SearchBox, tdCls } from "@/components/admin-ui";
import { FuelBadge, fuelOf } from "@/components/fuel";
import { PageShell, StateBadge, linkCls } from "@/components/ui";
import { FUEL_LABELS, FUEL_TYPES, isFuelType } from "@/lib/fuel";
import { requireRole } from "@/lib/auth/session";
import { formatCents } from "@/lib/money";
import { createClient } from "@/lib/supabase/server";
import { formatDateTime } from "@/lib/time";

export const metadata: Metadata = { title: "Listings" };

const TZ = "America/Los_Angeles";
const STATUSES = [
  { value: "", label: "All" },
  { value: "pending_review", label: "Awaiting review" },
  { value: "published", label: "Live" },
  { value: "paused", label: "Paused" },
  { value: "draft", label: "Draft" },
  { value: "archived", label: "Archived" },
];
const UUID = /^[0-9a-f-]{36}$/i;
const FUELS = [{ value: "", label: "Any fuel" }, ...FUEL_TYPES.map((f) => ({ value: f, label: FUEL_LABELS[f] }))];

type Row = {
  id: string;
  public_code: string;
  make: string;
  model: string;
  year: number;
  color: string;
  vehicle_type: string;
  fuel_type: string;
  daily_rate_cents: number;
  location_label: string;
  lifecycle_status: string;
  approved_at: string | null;
  created_at: string;
  partner: { id: string; display_name: string; verification_status: string } | null;
  photos: { storage_path: string; is_primary: boolean }[] | null;
};

/** HLR-A-01: every listing on Carrus; approve new ones, pause or archive any. */
export default async function AdminListingsPage({ searchParams }: { searchParams: Promise<{ status?: string; partner?: string; q?: string; fuel?: string; result?: string; detail?: string }> }) {
  await requireRole("admin", "/admin/listings");
  const { status = "", partner = "", q = "", fuel: fuelParam = "", result, detail } = await searchParams;
  const fuel = isFuelType(fuelParam) ? fuelParam : "";
  const filter = STATUSES.some((s) => s.value === status) ? status : "";
  const partnerId = UUID.test(partner) ? partner : "";
  const db = await createClient();
  let query = db
    .from("vehicles")
    .select("id, public_code, make, model, year, color, vehicle_type, fuel_type, daily_rate_cents, location_label, lifecycle_status, approved_at, created_at, partner:partners (id, display_name, verification_status), photos:vehicle_photos (storage_path, is_primary)")
    .neq("lifecycle_status", "pending_review")
    .order("created_at", { ascending: false })
    .limit(300);
  if (filter && filter !== "pending_review") query = query.eq("lifecycle_status", filter);
  if (partnerId) query = query.eq("partner_id", partnerId);
  if (fuel) query = query.eq("fuel_type", fuel);
  if (q) {
    const term = q.replace(/[%_,()]/g, " ");
    query = query.or(`make.ilike.%${term}%,model.ilike.%${term}%,public_code.ilike.%${term}%`);
  }
  let pendingQuery = db.from("vehicles").select(PENDING_LISTING_COLUMNS).eq("lifecycle_status", "pending_review").order("created_at");
  if (partnerId) pendingQuery = pendingQuery.eq("partner_id", partnerId);
  if (fuel) pendingQuery = pendingQuery.eq("fuel_type", fuel);
  const [{ data: rows }, { data: pending }, { data: all }, { data: owner }] = await Promise.all([
    query,
    pendingQuery,
    db.from("vehicles").select("lifecycle_status, fuel_type"),
    partnerId ? db.from("partners").select("display_name").eq("id", partnerId).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  const tally = (s: string) => (all ?? []).filter((v) => (!s || v.lifecycle_status === s) && (!fuel || v.fuel_type === fuel)).length;
  const fuelTally = (f: string) => (all ?? []).filter((v) => (!filter || v.lifecycle_status === filter) && (!f || v.fuel_type === f)).length;
  const keep = { partner: partnerId || undefined, q: q || undefined, fuel: fuel || undefined };
  const params = new URLSearchParams(Object.entries({ status: filter, partner: partnerId, fuel }).filter(([, v]) => v));
  const back = `/admin/listings${params.size ? `?${params}` : ""}`;
  const list = (rows ?? []) as unknown as Row[];

  return (
    <PageShell wide title="Listings" intro="Approve new listings before they reach search, and take down any live listing. A paused listing can be republished; an archived one stays out of search until you republish it.">
      <div className="space-y-6">
        <AdminResult result={result} detail={detail} />
        {owner && (
          <p className="text-sm text-gray-700">
            Showing listings from <span className="font-medium text-gray-900">{owner.display_name}</span>. <Link href="/admin/listings" className={linkCls}>Show all partners</Link>
          </p>
        )}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <FilterChips base="/admin/listings" param="status" current={filter} keep={keep} options={STATUSES.map((s) => ({ ...s, count: partnerId ? undefined : tally(s.value) }))} />
          <SearchBox base="/admin/listings" q={q} placeholder="Make, model or listing code" keep={{ status: filter, partner: partnerId, fuel }} />
        </div>
        <div className="flex flex-wrap items-center gap-3" data-testid="fuel-filter">
          <span className="text-sm font-medium text-gray-700">Fuel type</span>
          <FilterChips base="/admin/listings" param="fuel" current={fuel} keep={{ status: filter || undefined, partner: partnerId || undefined, q: q || undefined }} options={FUELS.map((f) => ({ ...f, count: partnerId ? undefined : fuelTally(f.value) }))} />
        </div>

        {(filter === "" || filter === "pending_review") && !q && (pending?.length ?? 0) > 0 && (
          <section aria-labelledby="pending-heading">
            <h2 id="pending-heading" className="mb-3 text-2xl text-gray-900">Awaiting review ({pending!.length})</h2>
            <ul className="grid gap-3 xl:grid-cols-2">
              {(pending as unknown as PendingListing[]).map((v) => <ListingReviewCard key={v.id} v={v} back="/admin/listings" />)}
            </ul>
          </section>
        )}

        {filter !== "pending_review" && (
          <section aria-labelledby="all-heading">
            <h2 id="all-heading" className="mb-3 text-2xl text-gray-900">{filter ? STATUSES.find((s) => s.value === filter)!.label : "Reviewed listings"} ({list.length})</h2>
            <AdminTable head={["Vehicle", "Partner", "Status", "Rate", "Location", "Added", "Actions"]} empty={list.length === 0 && (q ? `No listings match “${q}”.` : "No listings here.")}>
              {list.map((v) => {
                const photo = [...(v.photos ?? [])].sort((a, b) => Number(b.is_primary) - Number(a.is_primary))[0]?.storage_path ?? null;
                const name = `${v.year} ${v.make} ${v.model}`;
                const hidden = { vehicleId: v.id };
                return (
                  <tr key={v.id} data-testid="listing-row" data-code={v.public_code}>
                    <td className={tdCls}>
                      <div className="flex items-center gap-3">
                        <ListingThumb photo={photo} vehicle={{ make: v.make, model: v.model, year: v.year, color: v.color, type: v.vehicle_type }} className="aspect-[3/2] w-20 shrink-0 rounded-lg" sizes="5rem" />
                        <div>
                          {v.lifecycle_status === "published" && v.partner?.verification_status === "verified" ? (
                            <Link href={`/vehicles/${v.id}`} className={linkCls}>{name}</Link>
                          ) : (
                            <p className="font-medium text-gray-900">{name}</p>
                          )}
                          <p className="text-xs text-gray-600">{v.public_code} · {v.vehicle_type}</p>
                          <p className="mt-1"><FuelBadge fuel={fuelOf(v.fuel_type)} /></p>
                        </div>
                      </div>
                    </td>
                    <td className={tdCls}>
                      {v.partner ? <Link href={`/admin/listings?partner=${v.partner.id}`} className={linkCls}>{v.partner.display_name}</Link> : "—"}
                      {v.partner && v.partner.verification_status !== "verified" && <p className="mt-1"><StateBadge state={v.partner.verification_status} /></p>}
                    </td>
                    <td className={tdCls}><StateBadge state={v.lifecycle_status} /></td>
                    <td className={`${tdCls} whitespace-nowrap tabular-nums`}>{formatCents(v.daily_rate_cents)} / day</td>
                    <td className={tdCls}>{v.location_label}</td>
                    <td className={`${tdCls} whitespace-nowrap`}>{formatDateTime(v.created_at, TZ)}</td>
                    <td className={`${tdCls} min-w-72`}>
                      <div className="space-y-2">
                        {v.lifecycle_status === "published" && (
                          <ActionForm action={setListingStatusAction} hidden={{ ...hidden, status: "paused" }} back={back} label="Pause" reason="required" />
                        )}
                        {v.lifecycle_status !== "published" && v.approved_at && (
                          <ActionForm action={setListingStatusAction} hidden={{ ...hidden, status: "published" }} back={back} label="Republish" tone="primary" />
                        )}
                        {v.lifecycle_status !== "archived" && (
                          <ActionForm action={setListingStatusAction} hidden={{ ...hidden, status: "archived" }} back={back} label="Archive" tone="danger" reason="required" />
                        )}
                      </div>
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
