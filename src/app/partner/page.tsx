import type { Metadata } from "next";
import Link from "next/link";
import { AlertCircle, CalendarClock, ExternalLink, Inbox, KeyRound, Pencil, Plus } from "lucide-react";
import { StatTile } from "@/components/admin-ui";
import { VehicleImage } from "@/components/brand";
import { ListingSteps, PartnerHandbook } from "@/components/partner-guide";
import { ShareButton } from "@/components/share-button";
import { Notice, PageShell, StateBadge, btnPrimary, btnSecondary, cardCls, linkCls } from "@/components/ui";
import { requireVerifiedPartner } from "@/lib/auth/partner";
import { getNow } from "@/lib/clock";
import { formatCents } from "@/lib/money";
import { formatDateTime } from "@/lib/time";
import type { VehicleSnapshot } from "@/server/booking/service";
import { expirePendingRequests } from "@/server/booking/requests";
import { isOutOnRental } from "@/server/booking/out-on-rental";

export const metadata: Metadata = { title: "Partner dashboard" };

const SAVED: Record<string, string> = {
  draft: "Draft saved.",
  submit: "Listing submitted for administrator review. It is not public until approved.",
  save: "Changes saved.",
  pause: "Listing paused. It no longer appears in search.",
  resume: "Listing republished.",
  archive: "Listing archived.",
};
const HOUR = 3_600_000;
const BOOKED = ["confirmed", "ready_for_pickup", "active", "completed"];
const UPCOMING = ["pending_partner", "awaiting_payment", "confirmed", "ready_for_pickup", "active"];

type Task = { key: string; text: string; href: string; action: string };

export default async function PartnerDashboardPage({ searchParams }: { searchParams: Promise<{ saved?: string }> }) {
  const { saved } = await searchParams;
  const { partner, db } = await requireVerifiedPartner("/partner");
  await expirePendingRequests();
  const [{ data: vehicleRows }, { data: bookingRows }, { data: chargeRows }, { data: disputeRows }] = await Promise.all([
    db.from("vehicles").select("id, public_code, make, model, year, color, vehicle_type, daily_rate_cents, lifecycle_status, location_label, photos:vehicle_photos (storage_path, is_primary)").eq("partner_id", partner.id).order("public_code"),
    db.from("bookings").select("id, reference, state, pickup_at, return_at, total_cents, vehicle_id, vehicle_snapshot, contact_name, ready_at, returned_at").eq("partner_id", partner.id).order("pickup_at"),
    db.from("booking_charges").select("amount_cents, status, bookings!inner (partner_id)").eq("bookings.partner_id", partner.id),
    db.from("disputes").select("id, reference, status, bookings!inner (id, reference, partner_id)").eq("bookings.partner_id", partner.id).eq("status", "under_review"),
  ]);
  const vehicles = vehicleRows ?? [];
  const bookings = bookingRows ?? [];
  const now = getNow().getTime();
  const out = new Set(bookings.filter((b) => isOutOnRental(b, now)).map((b) => b.vehicle_id));
  const revenue = bookings.filter((b) => BOOKED.includes(b.state)).reduce((sum, b) => sum + b.total_cents, 0);
  const feesCharged = (chargeRows ?? []).filter((c) => c.status === "charged").reduce((s, c) => s + c.amount_cents, 0);
  const feesHeld = (chargeRows ?? []).filter((c) => c.status === "on_hold").reduce((s, c) => s + c.amount_cents, 0);
  const requests = bookings.filter((b) => b.state === "pending_partner");
  const live = vehicles.filter((v) => v.lifecycle_status === "published").length;
  const inReview = vehicles.filter((v) => v.lifecycle_status === "pending_review").length;
  const soon = bookings.filter((b) => ["confirmed", "ready_for_pickup"].includes(b.state) && new Date(b.pickup_at).getTime() - now < 7 * 24 * HOUR && new Date(b.pickup_at).getTime() > now - 24 * HOUR);
  const current = bookings.filter((b) => UPCOMING.includes(b.state)).sort((a, b) => a.pickup_at.localeCompare(b.pickup_at));
  const past = bookings.filter((b) => !UPCOMING.includes(b.state)).sort((a, b) => b.pickup_at.localeCompare(a.pickup_at));
  const name = (b: { vehicle_snapshot: unknown }) => {
    const v = b.vehicle_snapshot as VehicleSnapshot;
    return `${v.year} ${v.make} ${v.model}`;
  };

  // What needs the partner, most urgent first.
  const tasks: Task[] = [
    ...(disputeRows ?? []).map((d) => {
      const b = d.bookings as unknown as { id: string; reference: string };
      return { key: `d-${d.id}`, text: `Dispute #${d.reference} on ${b.reference} is under review; the fee is on hold until Carrus decides.`, href: `/partner/reservations/${b.id}`, action: "View" };
    }),
    ...bookings
      .filter((b) => b.state === "confirmed" && new Date(b.pickup_at).getTime() - now < 48 * HOUR)
      .map((b) => ({ key: `r-${b.id}`, text: `${b.reference}: ${name(b)} is picked up ${formatDateTime(b.pickup_at, (b.vehicle_snapshot as VehicleSnapshot).timeZone)}. Confirm it is clean and fueled.`, href: `/partner/reservations/${b.id}`, action: "Mark ready" })),
    ...bookings
      .filter((b) => b.state === "active" && new Date(b.return_at).getTime() < now)
      .map((b) => ({ key: `t-${b.id}`, text: `${b.reference}: ${name(b)} was due back ${formatDateTime(b.return_at, (b.vehicle_snapshot as VehicleSnapshot).timeZone)}. Record the return check.`, href: `/partner/reservations/${b.id}`, action: "Record return" })),
    ...vehicles
      .filter((v) => v.lifecycle_status !== "archived" && (v.photos ?? []).length === 0)
      .map((v) => ({ key: `p-${v.id}`, text: `${v.year} ${v.make} ${v.model} has no photos. Listings with photos get more bookings.`, href: `/partner/vehicles/${v.id}/edit#media`, action: "Add photos" })),
    ...vehicles
      .filter((v) => v.lifecycle_status === "draft")
      .map((v) => ({ key: `s-${v.id}`, text: `${v.year} ${v.make} ${v.model} is a draft. Submit it for review to get it into search.`, href: `/partner/vehicles/${v.id}/edit`, action: "Finish listing" })),
  ];
  const agenda = bookings
    .flatMap((b) => {
      const tz = (b.vehicle_snapshot as VehicleSnapshot).timeZone;
      const items: { key: string; at: string; tz: string; label: string; href: string }[] = [];
      if (["confirmed", "ready_for_pickup"].includes(b.state)) items.push({ key: `${b.id}-p`, at: b.pickup_at, tz, label: `Pickup · ${b.reference} · ${name(b)} · ${b.contact_name || "Customer"}`, href: `/partner/reservations/${b.id}` });
      if (["confirmed", "ready_for_pickup", "active"].includes(b.state)) items.push({ key: `${b.id}-r`, at: b.return_at, tz, label: `Return · ${b.reference} · ${name(b)}`, href: `/partner/reservations/${b.id}` });
      return items;
    })
    .filter((i) => {
      const t = new Date(i.at).getTime();
      return t > now - 24 * HOUR && t < now + 14 * 24 * HOUR;
    })
    .sort((a, b) => a.at.localeCompare(b.at));

  const reservationRow = (b: (typeof bookings)[number]) => {
    const v = b.vehicle_snapshot as unknown as VehicleSnapshot;
    return (
      <li key={b.id} className={`${cardCls} flex flex-wrap items-center justify-between gap-3 p-4`} data-testid="reservation-row" data-reference={b.reference}>
        <div className="min-w-0 text-sm text-gray-700">
          <p className="flex flex-wrap items-center gap-2 text-base font-semibold text-gray-900">
            <Link href={`/partner/reservations/${b.id}`} className="underline-offset-2 hover:underline">{b.reference}</Link>
            <StateBadge state={b.state} />
          </p>
          <p>{v.year} {v.make} {v.model} ({v.publicCode}) · {b.contact_name || "Customer"}</p>
          <p>{formatDateTime(b.pickup_at, v.timeZone)} to {formatDateTime(b.return_at, v.timeZone)}</p>
        </div>
        <p className="text-lg font-bold tabular-nums text-gray-900">{formatCents(b.total_cents)}</p>
      </li>
    );
  };

  return (
    <PageShell wide title="Partner dashboard" intro={`${partner.display_name} · Verified ${partner.kind === "company" ? "fleet partner" : "Rental Partner"}`}>
      <div className="space-y-10">
        <div className="flex flex-wrap items-center gap-2">
          <Link href="/partner/vehicles/new" className={btnPrimary}><Plus className="size-4" aria-hidden /> Add a vehicle</Link>
          <Link href="/inbox" className={btnSecondary}><Inbox className="size-4" aria-hidden /> Inbox</Link>
          <a href="#handbook" className={btnSecondary}>Partner handbook</a>
        </div>

        {saved && SAVED[saved] && <Notice tone="success"><span data-testid="partner-notice">{SAVED[saved]}</span></Notice>}

        {requests.length > 0 && (
          <Notice tone="warning" title={`${requests.length} booking request${requests.length === 1 ? "" : "s"} waiting for you`}>
            <ul className="mt-1 space-y-1" data-testid="pending-requests">
              {requests.map((r) => (
                <li key={r.id}>
                  <Link href={`/partner/reservations/${r.id}`} className="font-medium underline underline-offset-4">{r.reference}</Link> · {(r.vehicle_snapshot as unknown as VehicleSnapshot).make} {(r.vehicle_snapshot as unknown as VehicleSnapshot).model} · answer within 24 hours or it expires
                </li>
              ))}
            </ul>
          </Notice>
        )}

        <section aria-label="At a glance" className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
          <StatTile label="Live listings" value={live} hint={`${vehicles.length} listing${vehicles.length === 1 ? "" : "s"} in total`} />
          <StatTile label="In review" value={inReview} hint="Waiting for a Carrus administrator" />
          <StatTile label="Out on rental now" value={out.size} />
          <StatTile label="Pickups in the next 7 days" value={soon.length} />
          <StatTile label="Booked revenue" value={formatCents(revenue)} hint="Simulated payments" />
          <StatTile label="Return fees" value={formatCents(feesCharged)} hint={feesHeld ? `${formatCents(feesHeld)} on hold in disputes` : "Fuel and cleaning, collected"} />
        </section>

        {vehicles.length === 0 && (
          <section aria-labelledby="first-heading" className="space-y-4 rounded-3xl bg-accent-soft p-5 sm:p-8">
            <h2 id="first-heading" className="text-3xl text-gray-900">List your first car</h2>
            <p className="max-w-2xl text-gray-700">It takes about ten minutes. Have a few photos of the car and its registration and insurance card ready; you can save a draft and come back any time.</p>
            <ListingSteps compact />
            <Link href="/partner/vehicles/new" className={btnPrimary}><Plus className="size-4" aria-hidden /> Start your first listing</Link>
          </section>
        )}

        {tasks.length > 0 && (
          <section aria-labelledby="tasks-heading">
            <h2 id="tasks-heading" className="mb-3 flex items-center gap-2 text-2xl text-gray-900"><AlertCircle className="size-6 text-accent" aria-hidden /> Needs your attention ({tasks.length})</h2>
            <ul className={`${cardCls} divide-y divide-gray-100`} data-testid="partner-tasks">
              {tasks.map((t) => (
                <li key={t.key} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm text-gray-700">
                  <span className="min-w-0 flex-1">{t.text}</span>
                  <Link href={t.href} className={linkCls}>{t.action}</Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section aria-labelledby="fleet-heading">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 id="fleet-heading" className="text-2xl text-gray-900">Your vehicles</h2>
            <p className="text-sm text-gray-600">Edit any listing at any time. Changes to a live listing go live straight away.</p>
          </div>
          {vehicles.length === 0 ? (
            <p className={`${cardCls} p-5 text-sm text-gray-700`}>You have not listed a vehicle yet.</p>
          ) : (
            <ul className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
              {vehicles.map((v) => {
                const photo = [...(v.photos ?? [])].sort((a, b) => Number(b.is_primary) - Number(a.is_primary))[0]?.storage_path ?? null;
                const title = `${v.year} ${v.make} ${v.model}`;
                return (
                  <li key={v.id} className={`${cardCls} flex flex-col overflow-hidden`} data-testid="fleet-row" data-code={v.public_code}>
                    <VehicleImage photoUrl={photo} name={title} type={v.vehicle_type} color={v.color} className="aspect-[16/9] w-full" sizes="(min-width: 1536px) 33vw, (min-width: 768px) 50vw, 100vw" />
                    <div className="flex flex-1 flex-col gap-3 p-4 text-sm text-gray-700">
                      <div>
                        <p className="flex flex-wrap items-center gap-2 text-base font-semibold text-gray-900">
                          {title}
                          <StateBadge state={v.lifecycle_status} />
                          {out.has(v.id) && <StateBadge state="active" />}
                        </p>
                        <p>{v.public_code} · {v.location_label} · <span className="tabular-nums" data-testid="fleet-rate">{formatCents(v.daily_rate_cents)}</span> / day</p>
                        <p className="text-xs text-gray-600">{(v.photos ?? []).length} photo{(v.photos ?? []).length === 1 ? "" : "s"}</p>
                      </div>
                      <div className="mt-auto flex flex-wrap gap-2">
                        <Link href={`/partner/vehicles/${v.id}/edit`} className={`${btnPrimary} px-4 py-2 text-sm`}><Pencil className="size-4" aria-hidden /> Edit<span className="sr-only"> {v.public_code}</span></Link>
                        {v.lifecycle_status === "published" && (
                          <>
                            <Link href={`/vehicles/${v.id}`} className={`${btnSecondary} px-4 py-2 text-sm`}><ExternalLink className="size-4" aria-hidden /> View listing</Link>
                            <ShareButton path={`/vehicles/${v.id}`} title={`${title} on Carrus`} className="px-4 py-2 text-sm" />
                          </>
                        )}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <div className="grid gap-10 xl:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
          <section aria-labelledby="agenda-heading" className="min-w-0">
            <h2 id="agenda-heading" className="mb-3 flex items-center gap-2 text-2xl text-gray-900"><CalendarClock className="size-6 text-accent" aria-hidden /> Next two weeks</h2>
            {agenda.length ? (
              <ul className={`${cardCls} divide-y divide-gray-100 text-sm text-gray-700`} data-testid="partner-agenda">
                {agenda.map((i) => (
                  <li key={i.key} className="flex gap-3 px-4 py-3">
                    <KeyRound className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden />
                    <div className="min-w-0">
                      <p className="font-medium text-gray-900">{formatDateTime(i.at, i.tz)}</p>
                      <Link href={i.href} className="underline-offset-2 hover:underline">{i.label}</Link>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className={`${cardCls} p-5 text-sm text-gray-700`}>No pickups or returns in the next two weeks.</p>
            )}
          </section>

          <section aria-labelledby="reservations-heading" className="min-w-0 space-y-6">
            <div>
              <h2 id="reservations-heading" className="mb-3 text-2xl text-gray-900">Upcoming and active reservations</h2>
              {current.length === 0 ? (
                <p className={`${cardCls} p-5 text-sm text-gray-700`}>{bookings.length === 0 ? "No reservations yet." : "Nothing upcoming right now."}</p>
              ) : (
                <ul className="space-y-2">{current.map(reservationRow)}</ul>
              )}
            </div>
            {past.length > 0 && (
              <details className="group">
                <summary className="cursor-pointer list-none text-lg font-medium text-gray-900 [&::-webkit-details-marker]:hidden">
                  Past reservations ({past.length}) <span aria-hidden className="text-gray-500 group-open:hidden">· show</span>
                </summary>
                <ul className="mt-3 space-y-2">{past.map(reservationRow)}</ul>
              </details>
            )}
          </section>
        </div>

        <div id="handbook" className="scroll-mt-28">
          <PartnerHandbook />
        </div>
      </div>
    </PageShell>
  );
}
