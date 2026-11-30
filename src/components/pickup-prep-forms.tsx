"use client";

import { FileText, Upload } from "lucide-react";
import { useRouter } from "next/navigation";
import { useActionState, useRef, useState, useTransition } from "react";
import { signAgreementAction, uploadProfileDocumentAction, uploadRenterDocumentAction, type PrepState } from "@/app/actions/pickup-prep";
import { btnPrimary, btnSecondary, inputCls } from "@/components/ui";
import { downscaleImage } from "@/lib/client-image";
import type { DocumentKind } from "@/lib/pickup-tasks";

/** Typed-name signature for the rental agreement. */
export function AgreementForm({ bookingId, defaultName }: { bookingId: string; defaultName: string }) {
  const [state, action, pending] = useActionState<PrepState, FormData>(signAgreementAction, {});
  return (
    <form action={action} className="space-y-3" data-testid="agreement-form">
      <input type="hidden" name="bookingId" value={bookingId} />
      <div>
        <label htmlFor={`sign-${bookingId}`} className="mb-1 block text-sm font-medium text-gray-800">Type your full name to sign</label>
        <input id={`sign-${bookingId}`} name="signerName" defaultValue={defaultName} autoComplete="name" maxLength={80} className={`${inputCls} font-display text-lg`} />
      </div>
      <label className="flex items-start gap-2 text-sm text-gray-800">
        <input type="checkbox" name="agree" className="mt-0.5 size-4 accent-brand" />
        <span>I have read the rental agreement and agree to it.</span>
      </label>
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={pending} className={btnPrimary}>{pending ? "Signing…" : "Sign agreement"}</button>
        {state.message && <p role="status" className={`text-sm ${state.tone === "error" ? "font-medium text-red-700" : "text-gray-700"}`}>{state.message}</p>}
      </div>
    </form>
  );
}

const PDF_LIMIT = 4_000_000; // Vercel request cap is 4.5 MB.

/**
 * Pick a photo (shrunk in the browser) or a small PDF; uploads right away.
 * "booking" saves it for one reservation; "profile" saves it on the renter's
 * profile, where it counts for every reservation (guests pass the order or
 * booking made in this browser).
 */
export function DocumentUpload({
  bookingId,
  orderId,
  kind,
  label,
  hasFile,
  scope = "booking",
}: {
  bookingId?: string;
  orderId?: string;
  kind: DocumentKind;
  label: string;
  hasFile: boolean;
  scope?: "booking" | "profile";
}) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [state, setState] = useState<PrepState>({});
  const [pending, start] = useTransition();

  async function onPick(file: File | undefined) {
    if (!file) return;
    let blob: Blob = file;
    let name = file.name || "document";
    if (file.type === "application/pdf" || name.toLowerCase().endsWith(".pdf")) {
      if (file.size > PDF_LIMIT) return setState({ tone: "error", message: "PDFs must be 4 MB or smaller. Try a photo instead." });
    } else if (file.type.startsWith("image/")) {
      if (file.size > 25_000_000) return setState({ tone: "error", message: "That photo is too large." });
      blob = await downscaleImage(file, 1800, 0.85);
      name = "document.jpg";
    }
    const fd = new FormData();
    if (bookingId) fd.set("bookingId", bookingId);
    if (orderId) fd.set("orderId", orderId);
    fd.set("kind", kind);
    fd.set("file", blob, name);
    start(async () => {
      setState(await (scope === "profile" ? uploadProfileDocumentAction : uploadRenterDocumentAction)({}, fd));
      router.refresh();
    });
    if (input.current) input.current.value = "";
  }

  return (
    <div className="space-y-1.5">
      <button type="button" onClick={() => input.current?.click()} disabled={pending} className={`${hasFile ? btnSecondary : btnPrimary} text-sm`}>
        {hasFile ? <FileText className="size-4" aria-hidden /> : <Upload className="size-4" aria-hidden />}
        {pending ? "Uploading…" : hasFile ? `Replace ${label.toLowerCase()}` : `Upload ${label.toLowerCase()}`}
      </button>
      <input
        ref={input}
        type="file"
        accept="image/jpeg,image/png,image/webp,application/pdf"
        className="sr-only"
        aria-label={`${label} file`}
        onChange={(e) => onPick(e.target.files?.[0])}
      />
      {state.message && <p role="status" className={`text-sm ${state.tone === "error" ? "font-medium text-red-700" : "text-gray-700"}`}>{state.message}</p>}
    </div>
  );
}
