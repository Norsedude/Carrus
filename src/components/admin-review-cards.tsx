import { reviewListingAction, reviewPartnerAction } from "@/app/actions/partner";
import { ListingThumb, ReviewForm } from "@/components/admin-ui";
import { FuelBadge, fuelOf } from "@/components/fuel";
import { FUEL_LABELS } from "@/lib/fuel";
import { Badge, cardCls } from "@/components/ui";
import { formatCents } from "@/lib/money";
import { formatDateTime } from "@/lib/time";

const TZ = "America/Los_Angeles";

export type PendingPartner = {
  id: string;
  display_name: string;
  kind: string;
  created_at: string;
  partner_applications: { contact_email: string; contact_phone: string | null; fleet_size: number; notes: string | null } | { contact_email: string; contact_phone: string | null; fleet_size: number; notes: string | null }[] | null;
};

export type PendingListing = {
  id: string;
  public_code: string;
  make: string;
  model: string;
  year: number;
  color: string;
  vehicle_type: string;
  seats: number;
  transmission: string;
  fuel_type: string;
  daily_rate_cents: number;
  location_label: string;
  description: string;
  booking_mode: string;
  created_at: string;
  partner: { display_name: string; kind: string } | { display_name: string; kind: string }[] | null;
  photos: { storage_path: string; is_primary: boolean }[] | null;
};

const one = <T,>(x: T | T[] | null): T | null => (Array.isArray(x) ? (x[0] ?? null) : x);

/** HLR-A-01: a partner application with everything needed to decide. */
export function PartnerApplicationCard({ p, back }: { p: PendingPartner; back?: string }) {
  const app = one(p.partner_applications);
  return (
    <li className={`${cardCls} p-4 text-sm text-gray-700`} data-testid="pending-partner" data-name={p.display_name}>
      <div className="flex flex-wrap items-center gap-2">
        <p className="text-base font-semibold text-gray-900">{p.display_name}</p>
        <Badge tone={p.kind === "company" ? "blue" : "neutral"}>{p.kind === "company" ? "Fleet company" : "Individual host"}</Badge>
      </div>
      <p className="mt-1">Applied {formatDateTime(p.created_at, TZ)}</p>
      {app && (
        <p className="break-words">
          {app.contact_email}
          {app.contact_phone ? ` · ${app.contact_phone}` : ""} · plans {app.fleet_size} vehicle{app.fleet_size === 1 ? "" : "s"}
        </p>
      )}
      {app?.notes && <p className="mt-2 rounded-lg bg-gray-50 p-3 leading-relaxed">{app.notes}</p>}
      <ReviewForm idName="partnerId" id={p.id} action={reviewPartnerAction} label={p.display_name} back={back} />
    </li>
  );
}

/** HLR-A-01: a new listing, shown as customers would see it, before it goes public. */
export function ListingReviewCard({ v, back }: { v: PendingListing; back?: string }) {
  const partner = one(v.partner);
  const photo = [...(v.photos ?? [])].sort((a, b) => Number(b.is_primary) - Number(a.is_primary))[0]?.storage_path ?? null;
  const name = `${v.year} ${v.make} ${v.model}`;
  return (
    <li className={`${cardCls} flex flex-col gap-4 p-4 text-sm text-gray-700 sm:flex-row`} data-testid="pending-listing" data-code={v.public_code}>
      <ListingThumb photo={photo} vehicle={{ make: v.make, model: v.model, year: v.year, color: v.color, type: v.vehicle_type }} className="aspect-[3/2] w-full shrink-0 rounded-xl sm:w-48" sizes="12rem" withCredit />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-base font-semibold text-gray-900">{name}</p>
          {partner && <Badge tone={partner.kind === "company" ? "blue" : "neutral"}>{partner.kind === "company" ? "Fleet" : "Individual host"}</Badge>}
          <FuelBadge fuel={fuelOf(v.fuel_type)} />
        </div>
        <p className="mt-1">
          {v.public_code} · {v.color || "Color not given"} · {v.vehicle_type} · {v.seats} seats · {v.transmission} · {FUEL_LABELS[fuelOf(v.fuel_type)]} · {formatCents(v.daily_rate_cents)} / day
          {v.booking_mode === "request" ? " · request to book" : ""}
        </p>
        <p>
          {v.location_label} · {partner?.display_name} · submitted {formatDateTime(v.created_at, TZ)}
        </p>
        {v.description && <p className="mt-2 leading-relaxed text-gray-600">{v.description}</p>}
        <ReviewForm idName="vehicleId" id={v.id} action={reviewListingAction} label={name} back={back} />
      </div>
    </li>
  );
}

export const PENDING_PARTNER_COLUMNS = "id, display_name, kind, created_at, partner_applications (contact_email, contact_phone, fleet_size, notes)";
export const PENDING_LISTING_COLUMNS =
  "id, public_code, make, model, year, color, vehicle_type, seats, transmission, fuel_type, daily_rate_cents, location_label, description, booking_mode, created_at, partner:partners (display_name, kind), photos:vehicle_photos (storage_path, is_primary)";
