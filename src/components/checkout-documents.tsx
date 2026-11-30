import { CheckCircle2, IdCard } from "lucide-react";
import { DOCUMENT_KINDS, DOCUMENT_LABELS, type DocumentKind } from "@/lib/pickup-tasks";

/**
 * What checkout says about driver documents. Nothing is uploaded here, so
 * booking stays quick; the reservation is complete once the license and
 * insurance are on file (accounts that already saved them are done).
 */
export function CheckoutDocumentsNote({ onFile, guest }: { onFile: readonly DocumentKind[]; guest: boolean }) {
  const missing = DOCUMENT_KINDS.filter((k) => !onFile.includes(k));
  return (
    <div className="rounded-2xl border hairline p-4" data-testid="checkout-documents" data-missing={missing.length}>
      <p className="flex items-center gap-2 text-sm font-semibold text-gray-900"><IdCard className="size-4 text-accent" aria-hidden /> Driver documents</p>
      {missing.length === 0 ? (
        <ul className="mt-2 space-y-1 text-sm text-gray-700">
          {DOCUMENT_KINDS.map((k) => (
            <li key={k} className="flex items-center gap-2" data-testid="checkout-document" data-kind={k} data-state="on-file">
              <CheckCircle2 className="size-4 text-emerald-600" aria-hidden /> {DOCUMENT_LABELS[k]} on your profile
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-1 text-sm text-gray-600">
          After you book, upload your {missing.map((k) => DOCUMENT_LABELS[k].toLowerCase()).join(" and ")} to complete the reservation.
          {guest ? " With an account they stay on file, so your next booking is complete right away." : " They are saved to your profile, so your next booking is complete right away."}
        </p>
      )}
    </div>
  );
}
