import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Camera, ExternalLink } from "lucide-react";
import { VehicleForm } from "@/components/listing-editor";
import { DocumentManager, PhotoManager } from "@/components/partner-forms";
import { ShareButton } from "@/components/share-button";
import { Notice, PageShell, StateBadge, btnSecondary, cardCls, linkCls } from "@/components/ui";
import { requireVerifiedPartner } from "@/lib/auth/partner";
import { createAdminClient } from "@/lib/supabase/server";
import { utcToZonedLocal } from "@/lib/time";
import { KNOWN_LOCATIONS } from "@/server/search/location";
import { VEHICLE_TYPES } from "@/server/search/types";
import { MAX_VEHICLE_DOCS, vehicleDocuments } from "@/server/vehicles/documents";
import { hostProfile } from "@/server/vehicles/host-profile";
import { MAX_PHOTOS_PER_LISTING } from "@/server/vehicles/photos";

export const metadata: Metadata = { title: "Edit vehicle" };

const STATUS_HELP: Record<string, string> = {
  draft: "Only you can see this draft. Submit it for review when it is ready.",
  pending_review: "A Carrus administrator is reviewing this listing. You can keep editing; changes are part of the review.",
  published: "Live in search. Changes you save go live straight away.",
  paused: "Hidden from search. Republish it whenever you are ready.",
  archived: "Archived and hidden from search. You can still edit it and bring it back.",
};

export default async function EditVehiclePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ media?: string }> }) {
  const { id } = await params;
  const { media } = await searchParams;
  const { partner, db } = await requireVerifiedPartner(`/partner/vehicles/${id}/edit`);
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  // Scoped to the caller's own partner; RLS enforces the same rule.
  const { data: v } = await db.from("vehicles").select("*").eq("id", id).eq("partner_id", partner.id).maybeSingle();
  if (!v) notFound();
  const [{ data: windows }, { data: photoRows }, docs, host] = await Promise.all([
    db.from("availability_windows").select("start_at, end_at").eq("vehicle_id", v.id).order("start_at"),
    db.from("vehicle_photos").select("id, storage_path, is_primary, position").eq("vehicle_id", v.id).order("position"),
    vehicleDocuments(db, createAdminClient(), [v.id]),
    hostProfile(db, partner),
  ]);
  const w = windows?.[0];
  const rest = (windows ?? []).slice(1).map((x) => [utcToZonedLocal(new Date(x.start_at), v.time_zone), utcToZonedLocal(new Date(x.end_at), v.time_zone)]);
  const location = KNOWN_LOCATIONS.find((l) => l.label === v.location_label);
  const photos = [...(photoRows ?? [])].sort((a, b) => Number(b.is_primary) - Number(a.is_primary) || a.position - b.position);
  const live = v.lifecycle_status === "published";
  const name = `${v.year} ${v.make} ${v.model}`;

  return (
    <PageShell
      wide
      title={`Edit ${name}`}
      intro={
        <span className="flex flex-wrap items-center gap-2">
          Listing {v.public_code} <StateBadge state={v.lifecycle_status} />
          <span className="text-sm">{STATUS_HELP[v.lifecycle_status]}</span>
        </span>
      }
    >
      <div className="mx-auto max-w-5xl space-y-8">
        <div className="flex flex-wrap items-center gap-3">
          <Link href="/partner" className={linkCls}>Back to the dashboard</Link>
          {live && (
            <>
              <Link href={`/vehicles/${v.id}`} className={`${btnSecondary} ml-auto`}><ExternalLink className="size-4" aria-hidden /> View listing</Link>
              <ShareButton path={`/vehicles/${v.id}`} title={`${name} on Carrus`} />
            </>
          )}
        </div>
        {media === "partial" && (
          <Notice tone="warning" title="The listing is saved, but some files did not upload">Add the missing photos or documents below.</Notice>
        )}

        <section id="media" aria-labelledby="media-heading" className={`${cardCls} scroll-mt-28 space-y-8 p-5 sm:p-6`}>
          <div>
            <h2 id="media-heading" className="flex items-center gap-2 text-2xl text-gray-900"><Camera className="size-6 text-accent" aria-hidden /> Photos and documents</h2>
            <p className="mt-1 text-sm text-gray-600">The cover photo leads the listing in search. Documents are only for you and the Carrus administrators who review listings.</p>
          </div>
          <div>
            <h3 className="mb-3 text-lg text-gray-900">Photos</h3>
            <PhotoManager vehicleId={v.id} max={MAX_PHOTOS_PER_LISTING} photos={photos.map((p) => ({ id: p.id, url: p.storage_path, isPrimary: p.is_primary }))} />
          </div>
          <div id="documents">
            <h3 className="mb-3 text-lg text-gray-900">Documents</h3>
            <DocumentManager vehicleId={v.id} max={MAX_VEHICLE_DOCS} documents={(docs.get(v.id) ?? []).map((d) => ({ id: d.id, label: d.label, fileName: d.fileName, url: d.url }))} />
          </div>
        </section>

        <VehicleForm
          vehicleId={v.id}
          status={v.lifecycle_status}
          approved={Boolean(v.approved_at)}
          host={host}
          photos={photos.map((p) => p.storage_path)}
          initial={{
            make: v.make,
            model: v.model,
            year: String(v.year),
            color: v.color,
            vehicleType: v.vehicle_type,
            seats: String(v.seats),
            transmission: v.transmission,
            fuelType: v.fuel_type,
            description: v.description,
            pickupInstructions: v.pickup_instructions ?? "",
            locationId: location?.id ?? "",
            dailyRate: (v.daily_rate_cents / 100).toFixed(2),
            availableFrom: w ? utcToZonedLocal(new Date(w.start_at), v.time_zone) : "",
            availableUntil: w ? utcToZonedLocal(new Date(w.end_at), v.time_zone) : "",
            windows: JSON.stringify(rest),
            bookingMode: v.booking_mode,
          }}
          locations={KNOWN_LOCATIONS.map((l) => ({ value: l.id, label: l.label }))}
          types={[...VEHICLE_TYPES]}
        />
      </div>
    </PageShell>
  );
}
