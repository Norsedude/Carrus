"use client";

import { useRouter } from "next/navigation";
import { downscaleImage } from "@/lib/client-image";
import { ChevronLeft, ChevronRight, FileText } from "lucide-react";
import { useActionState, useState } from "react";
import type { FormState } from "@/app/actions/auth";
import { deletePhotoAction, deleteVehicleDocumentAction, makePrimaryPhotoAction, movePhotoAction, uploadPhotosAction, uploadVehicleDocumentAction, type PhotoState } from "@/app/actions/listing";
import { applyToFleetAction } from "@/app/actions/partner";
import { Field, Notice, RequiredMark, RequiredNote, btnPrimary, inputCls } from "@/components/ui";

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

export function FleetApplicationForm({ email }: { email: string }) {
  const [state, action, pending] = useActionState(applyToFleetAction, { fieldErrors: {}, values: { contactEmail: email, fleetSize: "1" } } as FormState);
  const v = state.values;
  const e = state.fieldErrors;
  return (
    <form action={action} noValidate className="space-y-4">
      {state.message && <Notice tone={state.tone ?? "error"}>{state.message}</Notice>}
      <RequiredNote />
      <SelectField label="I am applying as" name="kind" required value={v.kind} error={e.kind} options={[{ value: "individual", label: "An individual owner" }, { value: "company", label: "A rental company or fleet operator" }]} />
      <Field label="Name customers will see" name="displayName" required defaultValue={v.displayName} error={e.displayName} />
      <Field label="Contact email" name="contactEmail" type="email" required defaultValue={v.contactEmail} error={e.contactEmail} />
      <Field label="Contact phone (optional)" name="contactPhone" type="tel" defaultValue={v.contactPhone} error={e.contactPhone} />
      <Field label="Vehicles you plan to list" name="fleetSize" required inputMode="numeric" defaultValue={v.fleetSize} error={e.fleetSize} />
      <div>
        <label htmlFor="f-notes" className="mb-1 block text-sm font-medium text-gray-800">Anything we should know (optional)</label>
        <textarea id="f-notes" name="notes" rows={3} defaultValue={v.notes} className={inputCls} />
        {e.notes && <p className="mt-1 text-sm font-medium text-red-700">{e.notes}</p>}
      </div>
      <Notice tone="warning">
        Prototype: do not upload or send real identity documents. Verification here is a manual administrator review of this
        form only.
      </Notice>
      <button type="submit" disabled={pending} className={btnPrimary}>{pending ? "Submitting…" : "Submit application"}</button>
    </form>
  );
}

/** Upload, choose the cover, and remove listing photos. */
export function PhotoManager({ vehicleId, photos, max }: { vehicleId: string; photos: { id: string; url: string; isPrimary: boolean }[]; max: number }) {
  const router = useRouter();
  const [state, setState] = useState<PhotoState>({});
  const [pending, setPending] = useState(false);

  async function upload(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const input = event.currentTarget.elements.namedItem("photos") as HTMLInputElement;
    // Some file pickers hand back a multi-selection in reverse order: use file-name order.
    const files = [...(input.files ?? [])].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
    if (files.length === 0) return setState({ tone: "error", message: "Choose at least one photo." });
    if (photos.length + files.length > max) return setState({ tone: "error", message: `A listing can have up to ${max} photos. Remove some first.` });
    const tooBig = files.find((f) => f.size > 10_000_000);
    if (tooBig) return setState({ tone: "error", message: `${tooBig.name} is larger than 10 MB. Nothing was uploaded.` });
    setPending(true);
    let added = 0;
    for (const file of files) {
      const blob = await downscaleImage(file);
      const fd = new FormData();
      fd.set("vehicleId", vehicleId);
      fd.append("photos", blob, file.name.replace(/\.[^.]+$/, "") + (blob.type === "image/jpeg" ? ".jpg" : ""));
      const result = await uploadPhotosAction({}, fd);
      if (result.tone !== "success") {
        setState({ tone: "error", message: `${added ? `${added} photo${added === 1 ? "" : "s"} added. ` : ""}${result.message ?? "Upload failed."}` });
        setPending(false);
        router.refresh();
        return;
      }
      added += 1;
    }
    input.value = "";
    setState({ tone: "success", message: `${added} photo${added === 1 ? "" : "s"} added.` });
    setPending(false);
    router.refresh();
  }

  return (
    <div className="space-y-4">
      {state.message && <Notice tone={state.tone === "success" ? "success" : "error"}>{state.message}</Notice>}
      {photos.length === 0 ? (
        <p className="text-sm text-gray-600">No photos yet. Listings with photos get more bookings.</p>
      ) : (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4" data-testid="photo-list">
          {photos.map((p, i) => (
            <li key={p.id} className="relative overflow-hidden rounded-xl border hairline bg-white">
              <span className="absolute left-2 top-2 rounded-full bg-black/60 px-2 py-0.5 text-xs font-medium text-snow">{i + 1}</span>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={p.url} alt="" className="aspect-[4/3] w-full object-cover" />
              <div className="flex flex-wrap items-center justify-between gap-1 p-2 text-xs">
                {p.isPrimary ? (
                  <span className="rounded-full bg-accent-soft px-2 py-0.5 font-medium text-accent">Cover photo</span>
                ) : (
                  <form action={makePrimaryPhotoAction}>
                    <input type="hidden" name="vehicleId" value={vehicleId} />
                    <input type="hidden" name="photoId" value={p.id} />
                    <button type="submit" className="font-medium text-gray-700 underline underline-offset-2 hover:text-gray-900">Make cover</button>
                  </form>
                )}
                <form action={deletePhotoAction}>
                  <input type="hidden" name="vehicleId" value={vehicleId} />
                  <input type="hidden" name="photoId" value={p.id} />
                  <button type="submit" className="font-medium text-red-700 underline underline-offset-2">Remove</button>
                </form>
              </div>
              {!p.isPrimary && (
                <div className="flex justify-between border-t hairline px-2 py-1 text-xs">
                  {(["earlier", "later"] as const).map((direction) => {
                    const disabled = direction === "earlier" ? i <= 1 : i === photos.length - 1;
                    return (
                      <form key={direction} action={movePhotoAction}>
                        <input type="hidden" name="vehicleId" value={vehicleId} />
                        <input type="hidden" name="photoId" value={p.id} />
                        <input type="hidden" name="direction" value={direction} />
                        <button type="submit" disabled={disabled} className="inline-flex items-center gap-0.5 font-medium text-gray-700 hover:text-gray-900 disabled:opacity-30" aria-label={`Move photo ${i + 1} ${direction}`}>
                          {direction === "earlier" ? <><ChevronLeft className="size-3.5" aria-hidden /> Earlier</> : <>Later <ChevronRight className="size-3.5" aria-hidden /></>}
                        </button>
                      </form>
                    );
                  })}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      {photos.length < max && (
        <form onSubmit={upload} className="flex flex-wrap items-end gap-3">
          <div className="min-w-0 max-w-full flex-1">
            <label htmlFor="f-photos" className="mb-1 block text-sm font-medium text-gray-800">Add photos</label>
            <input id="f-photos" name="photos" type="file" accept="image/jpeg,image/png,image/webp" multiple className="block w-full max-w-full text-sm text-gray-700 file:mr-3 file:rounded-full file:border-0 file:bg-brand file:px-4 file:py-2 file:text-sm file:font-medium file:text-brand-contrast" />
            <p className="mt-1 text-xs text-gray-500">JPG, PNG or WebP, up to 10 MB each, {max} photos per listing.</p>
          </div>
          <button type="submit" disabled={pending} className={btnPrimary}>{pending ? "Uploading…" : "Upload"}</button>
        </form>
      )}
    </div>
  );
}

/** Registration, insurance and other paperwork for an existing listing. */
export function DocumentManager({ vehicleId, documents, max }: { vehicleId: string; documents: { id: string; label: string; fileName: string; url: string | null }[]; max: number }) {
  const [state, action, pending] = useActionState(uploadVehicleDocumentAction, {} as PhotoState);
  return (
    <div className="space-y-4">
      {state.message && <Notice tone={state.tone === "success" ? "success" : "error"}>{state.message}</Notice>}
      {documents.length === 0 ? (
        <p className="text-sm text-gray-600">No documents yet. Add the registration and proof of insurance so the administrator can approve the listing.</p>
      ) : (
        <ul className="space-y-2" data-testid="document-list">
          {documents.map((d) => (
            <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border hairline px-3 py-2 text-sm">
              <span className="flex min-w-0 items-center gap-2">
                <FileText className="size-4 shrink-0 text-accent" aria-hidden />
                <span className="font-medium text-gray-900">{d.label}</span>
                {d.url ? (
                  <a href={d.url} target="_blank" rel="noopener noreferrer" className="truncate text-gray-700 underline underline-offset-2">{d.fileName}</a>
                ) : (
                  <span className="truncate text-gray-600">{d.fileName}</span>
                )}
              </span>
              <form action={deleteVehicleDocumentAction}>
                <input type="hidden" name="vehicleId" value={vehicleId} />
                <input type="hidden" name="documentId" value={d.id} />
                <button type="submit" className="text-xs font-medium text-red-700 underline underline-offset-2">Remove</button>
              </form>
            </li>
          ))}
        </ul>
      )}
      {documents.length < max && (
        <form action={action} className="flex flex-wrap items-end gap-3">
          <input type="hidden" name="vehicleId" value={vehicleId} />
          <div>
            <label htmlFor="f-doc-kind-existing" className="mb-1 block text-sm font-medium text-gray-800">Document</label>
            <select id="f-doc-kind-existing" name="kind" defaultValue="registration" className={inputCls}>
              <option value="registration">Registration</option>
              <option value="insurance">Proof of insurance</option>
              <option value="other">Other document</option>
            </select>
          </div>
          <div className="min-w-0 max-w-full flex-1">
            <label htmlFor="f-document" className="mb-1 block text-sm font-medium text-gray-800">File</label>
            <input id="f-document" name="document" type="file" accept="application/pdf,image/jpeg,image/png,image/webp" required className="block w-full max-w-full text-sm text-gray-700 file:mr-3 file:rounded-full file:border-0 file:bg-brand file:px-4 file:py-2 file:text-sm file:font-medium file:text-brand-contrast" />
            <p className="mt-1 text-xs text-gray-500">PDF, JPG, PNG or WebP, up to 4 MB. Only you and Carrus administrators can open it.</p>
          </div>
          <button type="submit" disabled={pending} className={btnPrimary}>{pending ? "Uploading…" : "Upload"}</button>
        </form>
      )}
    </div>
  );
}
