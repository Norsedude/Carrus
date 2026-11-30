import Link from "next/link";
import { BadgeCheck, CalendarClock, CheckCircle2, Circle, ExternalLink, Fuel, MapPin, ShieldCheck } from "lucide-react";
import { Avatar } from "@/components/avatar";
import { VehicleImage } from "@/components/brand";
import { PickupDirections } from "@/components/pickup-directions";
import { AgreementForm, DocumentUpload } from "@/components/pickup-prep-forms";
import { Badge, btnPrimary, cardCls } from "@/components/ui";
import { formatCents } from "@/lib/money";
import { DOCUMENT_KINDS, DOCUMENT_LABELS, type DocumentKind } from "@/lib/pickup-tasks";
import { AGREEMENT_DISCLAIMER, agreementSections } from "@/lib/rental-agreement";
import { formatDateTime } from "@/lib/time";
import type { BookingRow } from "@/server/booking/access";
import type { PickupPrep, RenterDocument } from "@/server/booking/pickup-prep";
import type { VehicleSnapshot } from "@/server/booking/service";

const monthYear = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "long", year: "numeric" });

/** Car, host, pickup place and instructions. */
export function CarAndHost({ booking, prep }: { booking: BookingRow; prep: PickupPrep }) {
  const v = booking.vehicle_snapshot as unknown as VehicleSnapshot;
  const facts = [v.color, `${v.seats} seats`, v.transmission, v.vehicleType].filter(Boolean);
  return (
    <section className={`${cardCls} grid overflow-hidden md:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]`} aria-labelledby="car-heading" data-testid="car-and-host">
      <VehicleImage photoUrl={v.photoUrl} name={`${v.make} ${v.model}`} type={v.vehicleType} color={v.color} className="photo-luxe aspect-[16/10] h-full w-full rounded-none" sizes="(min-width: 768px) 30rem, 100vw" />
      <div className="flex flex-col gap-5 p-5 sm:p-6">
        <div>
          <p className="text-xs font-medium uppercase tracking-[0.14em] text-gray-500">Your car</p>
          <h2 id="car-heading" className="mt-1 text-2xl">{v.year} {v.make} {v.model}</h2>
          <ul className="mt-3 flex flex-wrap gap-1.5">
            {facts.map((f) => <li key={f}><Badge>{f}</Badge></li>)}
            <li><Badge tone="blue">Listing {v.publicCode}</Badge></li>
          </ul>
        </div>
        {prep.host && (
          <div className="border-t hairline pt-5" data-testid="host-card">
            <p className="text-xs font-medium uppercase tracking-[0.14em] text-gray-500">Your host</p>
            <div className="mt-2 flex items-center gap-3">
              <Avatar url={prep.host.avatarUrl} name={prep.host.name} className="size-12 text-lg" />
              <div className="min-w-0">
                <p className="flex flex-wrap items-center gap-1.5 font-semibold text-gray-900">
                  {prep.host.name}
                  {prep.host.verified && <span className="inline-flex items-center gap-1 text-xs font-medium text-accent"><BadgeCheck className="size-4" aria-hidden /> Verified host</span>}
                </p>
                <p className="text-sm text-gray-600">
                  {prep.host.kind === "company" ? "Rental company" : "Individual host"} · on Carrus since {monthYear(prep.host.memberSince)} · {prep.host.listings} {prep.host.listings === 1 ? "car" : "cars"} listed
                </p>
              </div>
            </div>
            <p className="mt-3 text-sm text-gray-600">Your host gets your name and phone number for this trip, and updates from your Carrus inbox.</p>
          </div>
        )}
      </div>
    </section>
  );
}

export type PickupPlace = { label: string; lat: number; lng: number; instructions: string; custom?: boolean };

/** Pickup place, times and instructions, with the directions map. */
export function PickupPanel({ pickup, pickupAt, returnAt, timeZone }: { pickup: PickupPlace; pickupAt: string; returnAt: string; timeZone: string }) {
  return (
    <section className={`${cardCls} p-5 sm:p-6`} aria-labelledby="pickup-heading" data-testid="pickup-details">
      <h2 id="pickup-heading" className="text-2xl">Pickup and return</h2>
      <div className="mt-4 grid gap-5 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
        <div className="space-y-4 text-sm text-gray-700">
          <p className="flex gap-2"><MapPin className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden /><span><span className="block font-semibold text-gray-900">{pickup.label}</span>Pickup and return at the same place</span></p>
          <p className="flex gap-2"><CalendarClock className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden /><span><span className="block font-semibold text-gray-900">Pickup {formatDateTime(pickupAt, timeZone)}</span>Return by {formatDateTime(returnAt, timeZone)}</span></p>
          <div className="rounded-2xl bg-gray-50 p-4" data-testid="pickup-instructions">
            <p className="mb-1 font-semibold text-gray-900">{pickup.custom ? "Instructions from your host" : "Pickup instructions"}</p>
            <p className="whitespace-pre-line leading-relaxed">{pickup.instructions}</p>
          </div>
        </div>
        <PickupDirections destination={{ lat: pickup.lat, lng: pickup.lng, label: pickup.label }} pickupAt={pickupAt} timeZone={timeZone} />
      </div>
    </section>
  );
}

export function PickupDetails({ booking, prep }: { booking: BookingRow; prep: PickupPrep }) {
  const v = booking.vehicle_snapshot as unknown as VehicleSnapshot;
  if (!prep.pickup) return null;
  return <PickupPanel pickup={prep.pickup} pickupAt={booking.pickup_at} returnAt={booking.return_at} timeZone={v.timeZone} />;
}

/**
 * After booking: the reservation is complete only once the driver's license
 * and proof of insurance are on file. Shown at the top of every trip page.
 */
export function ReservationCompletion({ missing, uploadHref = "#get-ready" }: { missing: readonly DocumentKind[]; uploadHref?: string }) {
  if (missing.length === 0) {
    return (
      <div className="flex items-start gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900" data-testid="reservation-complete" role="status">
        <ShieldCheck className="mt-0.5 size-5 shrink-0 text-emerald-700" aria-hidden />
        <p><span className="font-semibold">Reservation complete.</span> Your driver&apos;s license and proof of insurance are on file.</p>
      </div>
    );
  }
  const names = missing.map((k) => DOCUMENT_LABELS[k].toLowerCase()).join(" and ");
  return (
    <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950 sm:p-5" data-testid="reservation-incomplete" data-missing={missing.length} role="status">
      <p className="text-base font-semibold">Finish your reservation: upload your {names}</p>
      <p className="mt-1">Your booking and payment went through. The reservation is complete once these are on file; the host checks them and cannot hand over the keys without them.</p>
      <a href={uploadHref} className={`${btnPrimary} mt-3 text-sm`}>Upload documents</a>
    </div>
  );
}

/** Driver's license and insurance saved on the renter's profile (account page, external-source trips). */
export function DriverDocuments({ documents, timeZone, orderId, intro }: { documents: RenterDocument[]; timeZone: string; orderId?: string; intro?: string }) {
  const missing = DOCUMENT_KINDS.filter((k) => !documents.some((d) => d.kind === k)).length;
  return (
    <div className="space-y-4" data-testid="driver-documents" data-missing={missing}>
      {intro && <p className="text-sm text-gray-600">{intro}</p>}
      <ul className="divide-y hairline">
        {DOCUMENT_KINDS.map((kind) => {
          const d = documents.find((x) => x.kind === kind);
          return (
            <li key={kind} className="flex flex-wrap items-start justify-between gap-3 py-4 first:pt-0 last:pb-0" data-testid="driver-document" data-kind={kind} data-done={d ? "true" : "false"}>
              <div className="flex min-w-0 gap-3">
                <TaskIcon done={Boolean(d)} />
                <div>
                  <p className="font-semibold text-gray-900">{DOCUMENT_LABELS[kind]} {!d && <span className="ml-1 rounded-full bg-red-50 px-2 py-0.5 text-xs font-medium text-red-700">Required</span>}</p>
                  {d ? (
                    <p className="text-sm text-emerald-700">
                      Saved {formatDateTime(d.uploadedAt, timeZone)}
                      {d.url && (
                        <>
                          {" · "}
                          <a href={d.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 underline underline-offset-4">View <ExternalLink className="size-3" aria-hidden /></a>
                        </>
                      )}
                    </p>
                  ) : (
                    <p className="text-sm text-gray-600">{kind === "drivers_license" ? "A clear photo of the front, or a PDF." : "Your insurance card or declarations page (photo or PDF)."}</p>
                  )}
                </div>
              </div>
              <DocumentUpload scope="profile" orderId={orderId} kind={kind} label={DOCUMENT_LABELS[kind]} hasFile={Boolean(d)} />
            </li>
          );
        })}
      </ul>
      <p className="flex items-start gap-2 text-xs text-gray-500"><ShieldCheck className="mt-0.5 size-3.5 shrink-0" aria-hidden />Private: only you and the hosts of your reservations can open these, through links that expire after ten minutes.</p>
    </div>
  );
}

function TaskIcon({ done }: { done: boolean }) {
  return done ? <CheckCircle2 className="size-5 shrink-0 text-emerald-600" aria-hidden /> : <Circle className="size-5 shrink-0 text-gray-300" aria-hidden />;
}

/** The checklist: agreement, license, insurance and pickup photos, each with its action. */
export function GetReady({
  booking,
  prep,
  pickupCheckHref,
  freeCancelUntil,
  docScope = "booking",
}: {
  booking: BookingRow;
  prep: PickupPrep;
  pickupCheckHref: string;
  freeCancelUntil: string | null;
  /** "profile": a signed-in renter's uploads go on their profile (count for every booking). Guests: "booking". */
  docScope?: "booking" | "profile";
}) {
  if (prep.tasks.length === 0) return null;
  const v = booking.vehicle_snapshot as unknown as VehicleSnapshot;
  const done = prep.tasks.filter((t) => t.done).length;
  const doc = (k: DocumentKind) => prep.documents.find((d) => d.kind === k);
  const sections = agreementSections({
    renter: booking.contact_name || "The renter",
    host: prep.host?.name ?? v.partnerName,
    vehicle: `${v.year} ${v.make} ${v.model} (${v.publicCode})`,
    location: v.locationLabel,
    pickup: formatDateTime(booking.pickup_at, v.timeZone),
    dropoff: formatDateTime(booking.return_at, v.timeZone),
    total: formatCents(booking.total_cents),
    freeCancelUntil,
  });

  return (
    <section id="get-ready" className={`${cardCls} scroll-mt-28 p-5 sm:p-6`} aria-labelledby="ready-heading" data-testid="get-ready">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="ready-heading" className="text-2xl">Get ready for pickup</h2>
          <p className="mt-1 text-sm text-gray-600">Finish these before you arrive so pickup takes minutes.</p>
        </div>
        <p className="text-sm font-medium text-gray-900" data-testid="ready-progress">{done} of {prep.tasks.length} done</p>
      </div>
      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-gray-100" aria-hidden>
        <div className="h-full rounded-full bg-accent transition-[width] duration-700" style={{ width: `${(done / prep.tasks.length) * 100}%` }} />
      </div>
      <ol className="mt-5 divide-y hairline">
        {prep.tasks.map((t) => (
          <li key={t.key} className="flex gap-3 py-4 first:pt-0 last:pb-0" data-testid="prep-task" data-task={t.key} data-done={t.done ? "true" : "false"}>
            <TaskIcon done={t.done} />
            <div className="min-w-0 flex-1 space-y-2">
              <div>
                <p className={`font-semibold ${t.available || t.done ? "text-gray-900" : "text-gray-500"}`}>{t.title}</p>
                <p className="text-sm text-gray-600">{t.detail}</p>
              </div>
              {t.key === "agreement" && (
                <>
                  {prep.agreement ? (
                    <p className="text-sm text-emerald-700" data-testid="agreement-signed">Signed by {prep.agreement.signerName} on {formatDateTime(prep.agreement.signedAt, v.timeZone)}.</p>
                  ) : null}
                  <details className="group rounded-2xl border hairline" open={!prep.agreement}>
                    <summary className="cursor-pointer px-4 py-3 text-sm font-medium text-gray-900">Read the rental agreement</summary>
                    <div className="max-h-72 space-y-3 overflow-y-auto border-t hairline px-4 py-3 text-sm leading-relaxed text-gray-700" tabIndex={0} aria-label="Rental agreement text">
                      {sections.map((s) => (
                        <div key={s.heading}>
                          <p className="font-semibold text-gray-900">{s.heading}</p>
                          <p>{s.body}</p>
                        </div>
                      ))}
                      <p className="text-xs text-gray-500">{AGREEMENT_DISCLAIMER}</p>
                    </div>
                  </details>
                  {!prep.agreement && <AgreementForm bookingId={booking.id} defaultName={booking.contact_name ?? ""} />}
                </>
              )}
              {(t.key === "drivers_license" || t.key === "insurance") && (
                <div className="flex flex-wrap items-start gap-3">
                  {doc(t.key) && (
                    <p className="text-sm text-emerald-700">
                      {doc(t.key)!.source === "profile" ? "Saved on your profile" : `Uploaded ${formatDateTime(doc(t.key)!.uploadedAt, v.timeZone)}`}
                      {doc(t.key)!.url && (
                        <>
                          {" · "}
                          <a href={doc(t.key)!.url!} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 underline underline-offset-4">
                            View <ExternalLink className="size-3" aria-hidden />
                          </a>
                        </>
                      )}
                    </p>
                  )}
                  <DocumentUpload bookingId={booking.id} scope={docScope} kind={t.key} label={DOCUMENT_LABELS[t.key]} hasFile={Boolean(doc(t.key))} />
                </div>
              )}
              {t.key === "pickup_photos" && !t.done && t.available && (
                <Link href={pickupCheckHref} className={`${btnPrimary} text-sm`}>Take pickup photos</Link>
              )}
            </div>
          </li>
        ))}
      </ol>
      <p className="mt-4 flex items-start gap-2 text-xs text-gray-500"><ShieldCheck className="mt-0.5 size-3.5 shrink-0" aria-hidden />Documents are private: only you and your host can open them, through links that expire after ten minutes.</p>
    </section>
  );
}

/** What happens at pickup and at return (native reservations). */
export function AtPickup({ booking, prep, freeCancelUntil }: { booking: BookingRow; prep: PickupPrep; freeCancelUntil: string | null }) {
  const v = booking.vehicle_snapshot as unknown as VehicleSnapshot;
  return (
    <PickupSteps
      locationLabel={v.locationLabel}
      pickupAt={booking.pickup_at}
      returnAt={booking.return_at}
      timeZone={v.timeZone}
      freeCancelUntil={freeCancelUntil}
      verifiedHost={prep.host?.verified ?? false}
      who="host"
    />
  );
}

/** What happens at pickup and at return. */
export function PickupSteps({
  locationLabel,
  pickupAt,
  returnAt,
  timeZone,
  freeCancelUntil,
  verifiedHost,
  who,
}: {
  locationLabel: string;
  pickupAt: string;
  returnAt: string;
  timeZone: string;
  freeCancelUntil: string | null;
  verifiedHost: boolean;
  /** "host" (peer listing) or "counter" (Carrus Fleet / rental desk). */
  who: "host" | "counter";
}) {
  const person = who === "host" ? "your host" : "the Carrus agent";
  const steps = [
    `Arrive at ${locationLabel} at ${formatDateTime(pickupAt, timeZone)}.`,
    `Show ${person} the driver's license you uploaded. Only you may drive.`,
    who === "host"
      ? "Walk around the car together and take the pickup photos in Carrus (exterior, fuel gauge, interior). Anything not in your photos can be charged to you."
      : "Walk around the car and photograph any scratches or dents, the fuel gauge and the interior before you leave. Anything not in your photos can be charged to you.",
    "Check the tank is full and note the mileage, then get the keys.",
  ];
  const returning = [
    `Bring the car back to the same place by ${formatDateTime(returnAt, timeZone)}.`,
    "Refuel to the same level (full) and take your belongings.",
    "Hand back the keys. Late returns can be charged at the hourly rate.",
  ];
  return (
    <section className={`${cardCls} p-5 sm:p-6`} aria-labelledby="at-pickup-heading" data-testid="at-pickup">
      <h2 id="at-pickup-heading" className="text-2xl">At pickup</h2>
      <ol className="mt-4 space-y-3">
        {steps.map((s, i) => (
          <li key={i} className="flex gap-3 text-sm text-gray-700">
            <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-accent text-xs font-bold text-accent-contrast">{i + 1}</span>
            <span className="pt-0.5">{s}</span>
          </li>
        ))}
      </ol>
      <details className="mt-5 rounded-2xl border hairline">
        <summary className="cursor-pointer px-4 py-3 text-sm font-medium text-gray-900">When you return</summary>
        <ul className="list-disc space-y-1.5 border-t hairline px-8 py-3 text-sm text-gray-700">{returning.map((s) => <li key={s}>{s}</li>)}</ul>
      </details>
      <div className="mt-5 grid gap-3 text-sm text-gray-700 sm:grid-cols-2">
        <p className="flex gap-2 rounded-2xl bg-gray-50 p-3"><Fuel className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden />Full to full: you get it full and return it full.</p>
        <p className="flex gap-2 rounded-2xl bg-gray-50 p-3">
          <CalendarClock className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden />
          {freeCancelUntil ? `Free cancellation until ${freeCancelUntil}.` : "Cancelling now keeps one day's rate."}
        </p>
      </div>
      {!verifiedHost && <p className="mt-3 text-xs text-gray-500">This host is not verified yet.</p>}
      <p className="mt-4 text-xs text-gray-500">In an emergency call 911. Then tell {who === "host" ? "your host" : "Carrus"}.</p>
    </section>
  );
}
