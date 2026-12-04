"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Building2, Camera, ChevronLeft, ChevronRight, Cog, FileText, ImagePlus, MapPin, Palette, Plus, ShieldCheck, Star, Tag, Trash2, UserRound, Users } from "lucide-react";
import { uploadPhotosAction, uploadVehicleDocumentAction } from "@/app/actions/listing";
import { saveVehicleAction, type VehicleFormState } from "@/app/actions/partner";
import { VehicleImage } from "@/components/brand";
import { FuelBadge, FuelIcon, fuelOf } from "@/components/fuel";
import { FUEL_DETAILS, FUEL_TYPES, FUEL_LABELS, isFuelType } from "@/lib/fuel";
import { Badge, Field, Notice, RequiredMark, RequiredNote, btnDanger, btnPrimary, btnSecondary, cardCls, inputCls } from "@/components/ui";
import { downscaleImage } from "@/lib/client-image";

const MAX_PHOTOS = 8;
const MAX_DOC_BYTES = 4_000_000;
const DOC_KINDS = [
  { value: "registration", label: "Registration" },
  { value: "insurance", label: "Proof of insurance" },
  { value: "other", label: "Other document" },
];

export type HostProfile = { name: string; kind: string; memberSince: string; liveListings: number };

function SelectField({ label, name, options, value, error, required }: { label: string; name: string; options: { value: string; label: string }[]; value?: string; error?: string; required?: boolean }) {
  return (
    <div>
      <div className="mb-1 flex items-baseline"><label htmlFor={`f-${name}`} className="block text-sm font-medium text-gray-800">{label}</label>{required && <RequiredMark />}</div>
      <select id={`f-${name}`} name={name} required={required} defaultValue={value ?? ""} className={inputCls} aria-invalid={error ? true : undefined} aria-describedby={error ? `f-${name}-error` : undefined}>
        <option value="" disabled>Choose…</option>
        {options.map((o) => (
          <option key={o.value} value={o.value}>{o.label}</option>
        ))}
      </select>
      {error && <p id={`f-${name}-error`} className="mt-1 text-sm font-medium text-red-700">{error}</p>}
    </div>
  );
}

type QueuedPhoto = { key: string; file: File; url: string };
type QueuedDoc = { key: string; file: File; kind: string };

/**
 * Create or edit a listing. A new listing collects photos and documents first
 * (they upload right after the listing is saved); an existing one manages
 * them in the section above this form. The bottom of the page shows a live
 * preview of what renters will see.
 */
export function VehicleForm({
  vehicleId,
  status,
  approved,
  initial,
  locations,
  types,
  host,
  photos = [],
}: {
  vehicleId?: string;
  status?: string;
  approved?: boolean;
  initial: Record<string, string>;
  locations: { value: string; label: string }[];
  types: string[];
  host: HostProfile;
  /** Saved photo URLs, cover first (existing listings). */
  photos?: string[];
}) {
  const router = useRouter();
  const isNew = !vehicleId;
  const [state, setState] = useState<VehicleFormState>({ fieldErrors: {}, values: initial });
  const [pending, setPending] = useState(false);
  const [progress, setProgress] = useState("");
  const [live, setLive] = useState<Record<string, string>>(initial);
  const [queued, setQueued] = useState<QueuedPhoto[]>([]);
  const [docs, setDocs] = useState<QueuedDoc[]>([]);
  const [mediaError, setMediaError] = useState("");
  const top = useRef<HTMLDivElement>(null);
  const v = state.values;
  const e = state.fieldErrors;
  const [extra, setExtra] = useState<{ key: number; from: string; until: string }[]>(() => {
    try {
      return (JSON.parse(v.windows || "[]") as [string, string][]).map(([from, until], i) => ({ key: i, from, until }));
    } catch {
      return [];
    }
  });

  // Release preview object URLs when the page goes away.
  const urls = useRef<string[]>([]);
  useEffect(() => () => urls.current.forEach((u) => URL.revokeObjectURL(u)), []);

  function addPhotos(files: FileList | null) {
    setMediaError("");
    // Some file pickers hand back a multi-selection in reverse order: use file-name order.
    const list = [...(files ?? [])].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
    const room = MAX_PHOTOS - queued.length;
    const bad = list.find((f) => !/^image\/(jpeg|png|webp)$/.test(f.type) || f.size > 10_000_000);
    if (bad) return setMediaError(`${bad.name} is not a JPG, PNG or WebP image under 10 MB.`);
    if (list.length > room) setMediaError(`A listing can have up to ${MAX_PHOTOS} photos; the first ${room} were added.`);
    const added = list.slice(0, Math.max(room, 0)).map((file) => {
      const url = URL.createObjectURL(file);
      urls.current.push(url);
      return { key: `${file.name}-${file.size}-${Math.random()}`, file, url };
    });
    setQueued((q) => [...q, ...added]);
  }

  function addDocument(file: File | undefined, kind: string) {
    setMediaError("");
    if (!file) return;
    if (file.size > MAX_DOC_BYTES) return setMediaError(`${file.name} is larger than 4 MB. Upload a smaller scan or photo.`);
    if (!/^(application\/pdf|image\/(jpeg|png|webp))$/.test(file.type)) return setMediaError(`${file.name} is not a PDF, JPG, PNG or WebP file.`);
    setDocs((d) => [...d, { key: `${file.name}-${Math.random()}`, file, kind }]);
  }

  function readLive(form: HTMLFormElement) {
    const fd = new FormData(form);
    const next: Record<string, string> = {};
    for (const key of ["make", "model", "year", "color", "vehicleType", "seats", "transmission", "fuelType", "description", "locationId", "dailyRate", "bookingMode"]) next[key] = String(fd.get(key) ?? "");
    setLive(next);
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const submitter = (event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
    const fd = new FormData(form);
    for (const key of ["queuedPhotos", "queuedDocument", "queuedDocumentKind"]) fd.delete(key);
    if (submitter?.name) fd.set(submitter.name, submitter.value);
    fd.set("stay", "1");
    setPending(true);
    setProgress("Saving the listing…");
    const result = await saveVehicleAction(state, fd);
    if (result.tone !== "success" || !result.vehicleId) {
      setState(result);
      setPending(false);
      setProgress("");
      top.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }
    const problems: string[] = [];
    for (const [i, p] of queued.entries()) {
      setProgress(`Uploading photo ${i + 1} of ${queued.length}…`);
      const blob = await downscaleImage(p.file);
      const pd = new FormData();
      pd.set("vehicleId", result.vehicleId);
      pd.append("photos", blob, p.file.name.replace(/\.[^.]+$/, "") + (blob.type === "image/jpeg" ? ".jpg" : ""));
      const r = await uploadPhotosAction({}, pd);
      if (r.tone !== "success") problems.push(r.message ?? `${p.file.name} could not be uploaded.`);
    }
    for (const [i, d] of docs.entries()) {
      setProgress(`Uploading document ${i + 1} of ${docs.length}…`);
      const dd = new FormData();
      dd.set("vehicleId", result.vehicleId);
      dd.set("kind", d.kind);
      dd.set("document", d.file);
      const r = await uploadVehicleDocumentAction({}, dd);
      if (r.tone !== "success") problems.push(r.message ?? `${d.file.name} could not be uploaded.`);
    }
    if (problems.length) {
      // The listing is saved; send the partner to its edit page to finish the media.
      router.push(`/partner/vehicles/${result.vehicleId}/edit?media=partial#media`);
      return;
    }
    router.push(`/partner?saved=${result.intent ?? "save"}`);
  }

  const previewPhotos = isNew ? queued.map((q) => q.url) : photos;

  return (
    <div ref={top} className="scroll-mt-28 space-y-8">
      <form onSubmit={submit} onInput={(ev) => readLive(ev.currentTarget)} onChange={(ev) => readLive(ev.currentTarget)} noValidate className="space-y-8">
        {vehicleId && <input type="hidden" name="vehicleId" value={vehicleId} />}
        {state.message && state.tone !== "success" && <Notice tone={state.tone ?? "error"}><span data-testid="form-message">{state.message}</span></Notice>}

        {isNew && (
          <section id="media" aria-labelledby="media-heading" className={`${cardCls} space-y-5 p-5 sm:p-6`}>
            <div>
              <h2 id="media-heading" className="flex items-center gap-2 text-2xl text-gray-900"><Camera className="size-6 text-accent" aria-hidden /> Photos and documents</h2>
              <p className="mt-1 text-sm text-gray-600">Start here. Renters book the exact car in your photos, and the administrator checks your paperwork before approving the listing.</p>
            </div>
            {mediaError && <Notice tone="error">{mediaError}</Notice>}

            <div>
              <p className="text-sm font-medium text-gray-900">Photos <span className="font-normal text-gray-600">({queued.length} of {MAX_PHOTOS})</span></p>
              <p className="text-xs text-gray-600">Front three-quarter view first (it becomes the cover), then the sides, back, interior, trunk and dashboard. Daylight, no people or plates needed.</p>
              <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4" data-testid="queued-photos">
                {queued.map((p, i) => (
                  <li key={p.key} className="overflow-hidden rounded-xl border hairline bg-white">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={p.url} alt={`Photo ${i + 1}`} className="aspect-[4/3] w-full object-cover" />
                    <div className="flex items-center justify-between gap-1 border-b hairline px-2 py-1 text-xs">
                      <button type="button" disabled={i === 0} onClick={() => setQueued((q) => { const n = [...q]; [n[i - 1], n[i]] = [n[i], n[i - 1]]; return n; })} className="inline-flex items-center font-medium text-gray-700 hover:text-gray-900 disabled:opacity-30" aria-label={`Move photo ${i + 1} earlier`}><ChevronLeft className="size-3.5" aria-hidden /> Earlier</button>
                      <span className="text-gray-500">{i + 1}</span>
                      <button type="button" disabled={i === queued.length - 1} onClick={() => setQueued((q) => { const n = [...q]; [n[i], n[i + 1]] = [n[i + 1], n[i]]; return n; })} className="inline-flex items-center font-medium text-gray-700 hover:text-gray-900 disabled:opacity-30" aria-label={`Move photo ${i + 1} later`}>Later <ChevronRight className="size-3.5" aria-hidden /></button>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-1 p-2 text-xs">
                      {i === 0 ? (
                        <Badge tone="green">Cover</Badge>
                      ) : (
                        <button type="button" onClick={() => setQueued((q) => [q[i], ...q.filter((_, j) => j !== i)])} className="font-medium text-gray-700 underline underline-offset-2 hover:text-gray-900">Make cover</button>
                      )}
                      <button type="button" onClick={() => setQueued((q) => q.filter((_, j) => j !== i))} className="font-medium text-red-700 underline underline-offset-2">Remove</button>
                    </div>
                  </li>
                ))}
                {queued.length < MAX_PHOTOS && (
                  <li>
                    <label className="flex aspect-[4/3] cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-gray-300 text-sm text-gray-600 hover:border-gray-900 hover:text-gray-900 focus-within:outline-2 focus-within:outline-accent">
                      <ImagePlus className="size-6" aria-hidden />
                      Add photos
                      <input name="queuedPhotos" type="file" accept="image/jpeg,image/png,image/webp" multiple className="sr-only" onChange={(ev) => { addPhotos(ev.currentTarget.files); ev.currentTarget.value = ""; }} />
                    </label>
                  </li>
                )}
              </ul>
            </div>

            <div>
              <p className="text-sm font-medium text-gray-900">Documents</p>
              <p className="text-xs text-gray-600">Registration and proof of insurance help your listing get approved quickly. Only you and Carrus administrators can see them. PDF, JPG, PNG or WebP, up to 4 MB.</p>
              {docs.length > 0 && (
                <ul className="mt-3 space-y-2" data-testid="queued-documents">
                  {docs.map((d, i) => (
                    <li key={d.key} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border hairline px-3 py-2 text-sm">
                      <span className="flex min-w-0 items-center gap-2">
                        <FileText className="size-4 shrink-0 text-accent" aria-hidden />
                        <span className="font-medium text-gray-900">{DOC_KINDS.find((k) => k.value === d.kind)?.label}</span>
                        <span className="truncate text-gray-600">{d.file.name}</span>
                      </span>
                      <button type="button" onClick={() => setDocs((x) => x.filter((_, j) => j !== i))} className="text-xs font-medium text-red-700 underline underline-offset-2">Remove</button>
                    </li>
                  ))}
                </ul>
              )}
              {docs.length < 6 && <QueueDocument onAdd={addDocument} />}
            </div>
          </section>
        )}

        <section aria-labelledby="details-heading" className={`${cardCls} space-y-5 p-5 sm:p-6`}>
          <div>
            <h2 id="details-heading" className="text-2xl text-gray-900">The car</h2>
            <RequiredNote className="mt-1" />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Make" name="make" required defaultValue={v.make} error={e.make} />
            <Field label="Model" name="model" required defaultValue={v.model} error={e.model} />
            <Field label="Year" name="year" required inputMode="numeric" defaultValue={v.year} error={e.year} />
            <Field label="Color" name="color" defaultValue={v.color} error={e.color} />
            <SelectField label="Vehicle type" name="vehicleType" required value={v.vehicleType} error={e.vehicleType} options={types.map((t) => ({ value: t, label: t }))} />
            <Field label="Seats" name="seats" required inputMode="numeric" defaultValue={v.seats} error={e.seats} />
            <SelectField label="Transmission" name="transmission" value={v.transmission || "Automatic"} options={[{ value: "Automatic", label: "Automatic" }, { value: "Manual", label: "Manual" }]} />
            <FuelTypeField value={v.fuelType} error={e.fuelType} />
            <SelectField label="Pickup location" name="locationId" required value={v.locationId} error={e.locationId} options={locations} />
          </div>
          <div>
            <label htmlFor="f-description" className="mb-1 block text-sm font-medium text-gray-800">Description</label>
            <textarea id="f-description" name="description" rows={4} maxLength={2000} defaultValue={v.description} placeholder="Trim, features renters care about (CarPlay, AWD, roof rack, child seats), and any house rules such as pets or smoking." className={inputCls} />
          </div>
        </section>

        <section aria-labelledby="price-heading" className={`${cardCls} space-y-5 p-5 sm:p-6`}>
          <h2 id="price-heading" className="text-2xl text-gray-900">Price and booking</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Daily rate ($)" name="dailyRate" required inputMode="decimal" defaultValue={v.dailyRate} error={e.dailyRate} hint="Before fees. Customers always see the full itemized total." />
            <SelectField
              label="Booking mode"
              name="bookingMode"
              value={v.bookingMode || "instant"}
              options={[
                { value: "instant", label: "Instant: confirmed at checkout" },
                { value: "request", label: "Request to book: I approve each booking" },
              ]}
            />
          </div>
          <fieldset className="space-y-3 rounded-2xl border hairline p-4">
            <legend className="px-1 text-sm font-semibold text-gray-900">Availability</legend>
            <p className="text-xs text-gray-500">Add one window per period the car can be rented. Times are in the pickup location&apos;s time zone.</p>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Available from" name="availableFrom" type="datetime-local" required defaultValue={v.availableFrom} error={e.availableFrom} />
              <Field label="Available until" name="availableUntil" type="datetime-local" required defaultValue={v.availableUntil} error={e.availableUntil} />
            </div>
            {extra.map((w, i) => (
              <div key={w.key} className="grid items-end gap-4 sm:grid-cols-[1fr_1fr_auto]" data-testid="window-row">
                <Field id={`f-window-${w.key}-from`} label={`Window ${i + 2} from`} name="availableFrom" type="datetime-local" defaultValue={w.from} />
                <Field id={`f-window-${w.key}-until`} label={`Window ${i + 2} until`} name="availableUntil" type="datetime-local" defaultValue={w.until} />
                <button type="button" onClick={() => setExtra((rows) => rows.filter((r) => r.key !== w.key))} className={`${btnSecondary} px-3`} aria-label={`Remove window ${i + 2}`}>
                  <Trash2 className="size-4" aria-hidden />
                </button>
              </div>
            ))}
            {e.windows && <p className="text-sm font-medium text-red-700">{e.windows}</p>}
            {extra.length < 11 && (
              <button type="button" onClick={() => setExtra((rows) => [...rows, { key: Date.now(), from: "", until: "" }])} className={`${btnSecondary} text-sm`}>
                <Plus className="size-4" aria-hidden /> Add another window
              </button>
            )}
          </fieldset>
          <div>
            <label htmlFor="f-pickup" className="mb-1 block text-sm font-medium text-gray-800">Pickup instructions</label>
            <textarea
              id="f-pickup"
              name="pickupInstructions"
              rows={3}
              maxLength={1000}
              defaultValue={v.pickupInstructions}
              placeholder="Where to meet, parking level and spot, how keys are handed over, your phone hours."
              className={inputCls}
              aria-describedby="f-pickup-hint"
            />
            <p id="f-pickup-hint" className="mt-1 text-xs text-gray-500">Shown to renters only after they book. Leave empty to use the standard instructions.</p>
          </div>
        </section>

        <div className={`${cardCls} space-y-3 p-5 sm:p-6`}>
          {isNew && <p className="text-sm text-gray-600">Submitting sends the listing, photos and documents to a Carrus administrator. It is not public until approved. You can keep editing it at any time.</p>}
          {progress && <p className="text-sm font-medium text-gray-900" role="status">{progress}</p>}
          <div className="flex flex-wrap gap-2">
            {isNew || status === "draft" ? (
              <>
                <button type="submit" name="intent" value="submit" disabled={pending} className={btnPrimary}>Submit for review</button>
                <button type="submit" name="intent" value="draft" disabled={pending} className={btnSecondary}>Save draft</button>
              </>
            ) : (
              <button type="submit" name="intent" value="save" disabled={pending} className={btnPrimary}>Save changes</button>
            )}
            {status === "published" && <button type="submit" name="intent" value="pause" disabled={pending} className={btnSecondary}>Save and pause listing</button>}
            {(status === "paused" || status === "archived") && approved && <button type="submit" name="intent" value="resume" disabled={pending} className={btnSecondary}>Save and republish listing</button>}
            {(status === "paused" || status === "archived") && !approved && <button type="submit" name="intent" value="submit" disabled={pending} className={btnSecondary}>Submit for review</button>}
            {!isNew && status !== "archived" && <button type="submit" name="intent" value="archive" disabled={pending} className={btnDanger}>Archive listing</button>}
            <Link href="/partner" className={btnSecondary}>Cancel</Link>
          </div>
        </div>
      </form>

      <ListingPreview values={live} photos={previewPhotos} host={host} locations={locations} />
    </div>
  );
}

/** Gas, hybrid or electric, as three picture tiles. Spans the full row of the details grid. */
function FuelTypeField({ value, error }: { value?: string; error?: string }) {
  return (
    <fieldset className="sm:col-span-2" aria-describedby={error ? "f-fuelType-error" : "f-fuelType-hint"}>
      <legend className="mb-1 block text-sm font-medium text-gray-800">Fuel type<RequiredMark /></legend>
      <div className="grid gap-2 sm:grid-cols-3" role="radiogroup" aria-label="Fuel type">
        {FUEL_TYPES.map((fuel) => (
          <label key={fuel} className="cursor-pointer">
            <input type="radio" name="fuelType" value={fuel} defaultChecked={value === fuel} required className="peer sr-only" data-testid={`fuel-${fuel}`} />
            <span className="flex h-full items-start gap-3 rounded-xl border border-gray-300 p-3 transition-colors hover:border-gray-900 peer-checked:border-accent peer-checked:bg-accent-soft peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent">
              <span aria-hidden className="flex size-9 shrink-0 items-center justify-center rounded-full bg-white text-accent">
                <FuelIcon fuel={fuel} className="size-5" />
              </span>
              <span className="min-w-0">
                <span className="block font-semibold text-gray-900">{fuel === "gas" ? "Gas (ICE)" : FUEL_DETAILS[fuel].title}</span>
                <span className="block text-xs text-gray-600">{fuel === "gas" ? "Gasoline engine" : fuel === "hybrid" ? "Gas plus electric motor" : "Battery electric, plugs in"}</span>
              </span>
            </span>
          </label>
        ))}
      </div>
      {error ? (
        <p id="f-fuelType-error" className="mt-1 text-sm font-medium text-red-700">{error}</p>
      ) : (
        <p id="f-fuelType-hint" className="mt-1 text-xs text-gray-500">Shown to renters on search results and the listing, and used for their fuel or charging cost estimate.</p>
      )}
    </fieldset>
  );
}

function QueueDocument({ onAdd }: { onAdd: (file: File | undefined, kind: string) => void }) {
  const [kind, setKind] = useState("registration");
  return (
    <div className="mt-3 flex flex-wrap items-end gap-3">
      <div>
        <label htmlFor="f-doc-kind" className="mb-1 block text-xs font-medium text-gray-700">Document</label>
        <select id="f-doc-kind" name="queuedDocumentKind" value={kind} onChange={(ev) => setKind(ev.target.value)} className={`${inputCls} py-2`}>
          {DOC_KINDS.map((k) => <option key={k.value} value={k.value}>{k.label}</option>)}
        </select>
      </div>
      <label className={`${btnSecondary} cursor-pointer px-4 py-2 text-sm focus-within:outline-2 focus-within:outline-accent`}>
        <Plus className="size-4" aria-hidden /> Choose file
        <input name="queuedDocument" type="file" accept="application/pdf,image/jpeg,image/png,image/webp" className="sr-only" onChange={(ev) => { onAdd(ev.currentTarget.files?.[0], kind); ev.currentTarget.value = ""; }} />
      </label>
    </div>
  );
}

const money = (raw: string) => {
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? n.toLocaleString("en-US", { style: "currency", currency: "USD" }) : "$—";
};

/** What the public listing page will look like, from the values typed so far. */
export function ListingPreview({ values, photos, host, locations }: { values: Record<string, string>; photos: string[]; host: HostProfile; locations: { value: string; label: string }[] }) {
  const make = values.make || "Make";
  const model = values.model || "Model";
  const type = values.vehicleType || "Sedan";
  const location = locations.find((l) => l.value === values.locationId)?.label ?? "Pickup location";
  const glance = [
    { icon: Users, label: values.seats ? `${values.seats} seats` : "Seats" },
    { icon: Tag, label: values.vehicleType || "Type" },
    { icon: Cog, label: values.transmission || "Automatic" },
    { icon: null, label: isFuelType(values.fuelType) ? FUEL_LABELS[values.fuelType] : "Fuel type" },
    { icon: Palette, label: values.color || "Color" },
  ];
  return (
    <section aria-labelledby="preview-heading" className="space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="preview-heading" className="text-2xl text-gray-900">Preview: what renters see</h2>
        <p className="text-sm text-gray-600">Updates as you type. Booking is turned off in the preview.</p>
      </div>
      <div className="rounded-3xl border-2 border-dashed border-accent/40 p-4 sm:p-6" data-testid="listing-preview">
        <p className="text-3xl text-gray-900 sm:text-4xl">{make} {model}</p>
        <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[0.95rem] text-gray-500">
          <span>{values.year || "Year"}</span>
          <span className="inline-flex items-center gap-1.5">
            {host.kind === "company" ? <Building2 className="size-4 text-accent" aria-hidden /> : <UserRound className="size-4 text-accent" aria-hidden />}
            {host.name}
          </span>
          <Badge tone="green">Verified listing</Badge>
          <Badge tone="blue">Exact vehicle</Badge>
          {isFuelType(values.fuelType) && <FuelBadge fuel={values.fuelType} />}
          {values.bookingMode === "request" && <Badge tone="amber">Host approval required</Badge>}
        </p>

        <div className="mt-5 grid gap-6 lg:grid-cols-[1fr_18rem]">
          <div className="min-w-0 space-y-5">
            {photos[0] ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={photos[0]} alt={`${make} ${model}`} className="aspect-[16/10] w-full rounded-2xl object-cover" />
            ) : (
              <div>
                <VehicleImage photoUrl={null} name={`${make} ${model}`} type={type} color={values.color || ""} className="aspect-[16/10] w-full rounded-2xl" sizes="40rem" />
                <p className="mt-2 text-sm text-gray-500">Illustration only. Add photos so renters see your actual car.</p>
              </div>
            )}
            {photos.length > 1 && (
              <ul className="flex gap-3 overflow-x-auto pb-1" aria-label="More photos">
                {photos.slice(1).map((url, i) => (
                  // eslint-disable-next-line @next/next/no-img-element
                  <li key={url} className="shrink-0"><img src={url} alt={`Photo ${i + 2}`} className="aspect-[4/3] w-28 rounded-xl object-cover" /></li>
                ))}
              </ul>
            )}
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {glance.map(({ icon: Icon, label }) => (
                <li key={label} className={`${cardCls} p-3`}>
                  {Icon ? <Icon className="size-5 text-accent" aria-hidden /> : <FuelIcon fuel={fuelOf(values.fuelType)} className="size-5 text-accent" />}
                  <p className="mt-1.5 text-sm font-semibold text-gray-900">{label}</p>
                </li>
              ))}
            </ul>
            <p className="leading-relaxed text-gray-600">{values.description || "Your description appears here."}</p>

            <div className={`${cardCls} flex items-center gap-4 p-4`}>
              <span aria-hidden className="flex size-12 shrink-0 items-center justify-center rounded-full bg-accent-soft font-display text-xl font-semibold text-accent">{host.name[0]}</span>
              <div className="text-sm">
                <p className="text-lg text-gray-900">{host.kind === "company" ? "Rented from" : "Hosted by"} {host.name}</p>
                <p className="text-gray-500">Verified Rental Partner since {host.memberSince} · {host.liveListings} live listing{host.liveListings === 1 ? "" : "s"} · {values.bookingMode === "request" ? "Host approval required" : "Instant confirmation"}</p>
              </div>
            </div>

            <div className={`${cardCls} p-4`}>
              <p className="flex items-center gap-1" aria-label="No ratings yet">
                {[0, 1, 2, 3, 4].map((i) => <Star key={i} className="size-4 text-gray-300" aria-hidden />)}
                <span className="ml-2 text-sm font-medium text-gray-900">New listing</span>
              </p>
              <p className="mt-1 text-sm text-gray-600">Ratings and reviews appear here after renters complete trips in this car.</p>
            </div>

            <p className="flex items-start gap-2 text-sm text-gray-900"><MapPin className="mt-0.5 size-4 shrink-0 text-gray-500" aria-hidden /> {location}</p>
          </div>

          <div className={`${cardCls} h-fit space-y-3 p-4`}>
            <p className="font-display text-3xl font-semibold tabular-nums text-gray-900">{money(values.dailyRate)}/day</p>
            <p className="text-sm text-gray-500">Renters pick dates and see the full total with fees and taxes.</p>
            <button type="button" disabled className={`${btnPrimary} w-full`}>{values.bookingMode === "request" ? "Request to book" : "Reserve this vehicle"}</button>
            <p className="flex items-center gap-2 text-xs text-gray-600"><ShieldCheck className="size-4 text-accent" aria-hidden /> Free cancellation up to 24 hours before pickup</p>
          </div>
        </div>
      </div>
    </section>
  );
}
