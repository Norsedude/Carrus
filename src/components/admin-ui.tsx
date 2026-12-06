import Link from "next/link";
import { CameraOff } from "lucide-react";
import { VehicleImage } from "@/components/brand";
import { Suspense, type ReactNode } from "react";
import { PhotoCredit } from "@/components/photo-credit";
import { Notice, btnDanger, btnPrimary, btnSecondary, cardCls, inputCls } from "@/components/ui";
import { stockPhoto } from "@/server/vehicles/stock-photo";

const RESULTS: Record<string, string> = {
  partner: "Partner application updated.",
  listing: "Listing review recorded.",
  partner_status: "Partner updated.",
  listing_status: "Listing updated.",
  account: "Account updated.",
  role: "Administrator role updated.",
  support: "Support request updated.",
};

/** The outcome of the last admin action, read from ?result= and ?detail=. */
export function AdminResult({ result, detail }: { result?: string; detail?: string }) {
  if (result === "error") return <Notice tone="error" title="That action was not completed">{detail}</Notice>;
  if (result === "demo" || result === "support_deleted") return <Notice tone="success">{detail || "Support request deleted."}</Notice>;
  if (result && RESULTS[result]) return <Notice tone="success">{RESULTS[result]}</Notice>;
  return null;
}

export function StatTile({ label, value, hint, href }: { label: string; value: ReactNode; hint?: ReactNode; href?: string }) {
  const body = (
    <>
      <p className="text-sm text-gray-600">{label}</p>
      <p className="mt-1 font-display text-3xl font-semibold tracking-[-0.02em] text-gray-900 tabular-nums">{value}</p>
      {hint && <p className="mt-1 text-xs text-gray-600">{hint}</p>}
    </>
  );
  return href ? (
    <Link href={href} className={`${cardCls} block p-4 transition-colors hover:border-gray-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent`}>
      {body}
    </Link>
  ) : (
    <div className={`${cardCls} p-4`}>{body}</div>
  );
}

/** Filter chips that set one query parameter (and keep the search box's text). */
export function FilterChips({ base, param, current, options, keep }: { base: string; param: string; current: string; options: { value: string; label: string; count?: number }[]; keep?: Record<string, string | undefined> }) {
  return (
    <ul className="flex flex-wrap gap-2" aria-label="Filter">
      {options.map((o) => {
        const params = new URLSearchParams();
        for (const [k, v] of Object.entries(keep ?? {})) if (v) params.set(k, v);
        if (o.value) params.set(param, o.value);
        const query = params.toString();
        const active = current === o.value;
        return (
          <li key={o.value || "all"}>
            <Link
              href={query ? `${base}?${query}` : base}
              aria-current={active ? "true" : undefined}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-[0.85rem] ${
                active ? "border-accent bg-accent font-medium text-accent-contrast" : "border-gray-300 text-gray-700 hover:border-gray-900"
              }`}
            >
              {o.label}
              {o.count !== undefined && <span className="tabular-nums opacity-80">{o.count}</span>}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

/** A search box that submits as ?q= on the same page, keeping one filter. */
export function SearchBox({ base, q, placeholder, keep }: { base: string; q?: string; placeholder: string; keep?: Record<string, string | undefined> }) {
  return (
    <form action={base} className="flex w-full max-w-md gap-2" role="search">
      {Object.entries(keep ?? {}).map(([k, v]) => (v ? <input key={k} type="hidden" name={k} value={v} /> : null))}
      <label className="sr-only" htmlFor="admin-q">{placeholder}</label>
      <input id="admin-q" name="q" defaultValue={q} placeholder={placeholder} className={inputCls} />
      <button type="submit" className={btnSecondary}>Search</button>
    </form>
  );
}

/**
 * One admin action as a small form: hidden ids, an optional reason box, and a
 * button. The page's current URL goes along as `back` so the result shows there.
 */
export function ActionForm({
  action,
  hidden,
  back,
  label,
  tone = "secondary",
  reason,
  testId,
}: {
  action: (form: FormData) => Promise<void>;
  hidden: Record<string, string>;
  back: string;
  label: string;
  tone?: "primary" | "secondary" | "danger";
  /** Show a reason box; "required" also marks it required in the browser. */
  reason?: "required" | "optional";
  testId?: string;
}) {
  const cls = tone === "primary" ? btnPrimary : tone === "danger" ? btnDanger : btnSecondary;
  const id = `r-${Object.values(hidden).join("-")}-${label.replace(/\W+/g, "-").toLowerCase()}`;
  return (
    <form action={action} className="flex flex-wrap items-end gap-2" data-testid={testId}>
      {Object.entries(hidden).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      <input type="hidden" name="back" value={back} />
      {reason && (
        <div className="min-w-44 flex-1">
          <label htmlFor={id} className="mb-1 block text-xs font-medium text-gray-700">Reason{reason === "optional" ? " (optional)" : ""}</label>
          <input id={id} name="reason" maxLength={300} required={reason === "required"} minLength={reason === "required" ? 3 : undefined} className={`${inputCls} py-2`} />
        </div>
      )}
      <button type="submit" className={`${cls} px-4 py-2 text-sm`}>{label}</button>
    </form>
  );
}

/** Rows of a simple admin table that scrolls sideways on narrow screens. */
export function AdminTable({ head, children, empty }: { head: ReactNode[]; children: ReactNode; empty?: string | false }) {
  if (empty) return <p className={`${cardCls} p-4 text-sm text-gray-700`}>{empty}</p>;
  return (
    <div className={`${cardCls} overflow-x-auto`}>
      <table className="w-full min-w-[720px] text-left text-sm text-gray-700">
        <thead className="border-b hairline text-xs uppercase tracking-wide text-gray-500">
          <tr>{head.map((h, i) => <th key={i} scope="col" className="px-4 py-3 font-medium">{h}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-gray-100">{children}</tbody>
      </table>
    </div>
  );
}

export const tdCls = "px-4 py-3 align-top";

/** Approve, or reject with a reason, for a waiting partner application or listing. */
export function ReviewForm({ idName, id, action, label, back = "/admin" }: { idName: string; id: string; action: (form: FormData) => Promise<void>; label: string; back?: string }) {
  return (
    <form action={action} className="mt-3 flex flex-wrap items-end gap-2">
      <input type="hidden" name={idName} value={id} />
      <input type="hidden" name="back" value={back} />
      <div className="min-w-48 flex-1">
        <label htmlFor={`reason-${id}`} className="mb-1 block text-xs font-medium text-gray-700">
          Reason (required to reject)
        </label>
        <input id={`reason-${id}`} name="reason" className={`${inputCls} py-2`} />
      </div>
      <button type="submit" name="decision" value="approve" className={`${btnPrimary} px-4 py-2 text-sm`}>
        Approve<span className="sr-only"> {label}</span>
      </button>
      <button type="submit" name="decision" value="reject" className={`${btnDanger} px-4 py-2 text-sm`}>
        Reject<span className="sr-only"> {label}</span>
      </button>
    </form>
  );
}

type ThumbProps = {
  photo: string | null;
  vehicle: { make: string; model: string; year: number; color: string; type: string };
  className: string;
  sizes: string;
  /** Room for a credit line under a stock photo (review cards); small thumbnails credit in the badge's tooltip and link. */
  withCredit?: boolean;
};

/**
 * A listing's cover photo for reviewers. When the partner has not uploaded
 * any, a matching photo of the same model, year and color from Wikimedia
 * Commons stands in, labeled "Stock photo" so it is never mistaken for the
 * partner's own; only if none is found does the tile say so.
 */
export function ListingThumb({ photo, vehicle, className, sizes, withCredit }: ThumbProps) {
  const name = `${vehicle.year} ${vehicle.make} ${vehicle.model}`;
  if (photo) return <VehicleImage photoUrl={photo} name={name} type={vehicle.type} color={vehicle.color} className={className} sizes={sizes} />;
  return (
    <Suspense fallback={<div className={`${className} shrink-0 animate-pulse rounded-lg bg-gray-100`} aria-label="Looking up a stock photo" />}>
      <StockThumb vehicle={vehicle} name={name} className={className} sizes={sizes} withCredit={withCredit} />
    </Suspense>
  );
}

async function StockThumb({ vehicle, name, className, sizes, withCredit }: Omit<ThumbProps, "photo"> & { name: string }) {
  const stock = await stockPhoto(vehicle);
  if (!stock) {
    return (
      <div className={`${className} flex flex-col items-center justify-center gap-1 border border-dashed border-gray-300 bg-gray-50 text-center text-xs text-gray-600`} data-testid="no-photo">
        <CameraOff className="size-5" aria-hidden />
        No photos uploaded
      </div>
    );
  }
  return (
    <div className="shrink-0" data-testid="stock-photo">
      <div className="relative">
        <VehicleImage photoUrl={stock.url} name={name} type={vehicle.type} color={vehicle.color} className={className} sizes={sizes} />
        <a
          href={stock.sourceUrl}
          target="_blank"
          rel="noopener noreferrer"
          title={`No photos uploaded yet. Stock photo of the same model: ${stock.title} by ${stock.author}, ${stock.license}, via Wikimedia Commons.`}
          className="absolute left-1 top-1 rounded bg-black/75 px-1.5 py-0.5 text-[0.65rem] font-semibold leading-tight text-white hover:bg-black"
        >
          Stock photo
        </a>
      </div>
      {withCredit && (
        <>
          <p className="mt-1 text-[0.7rem] text-amber-700">No photos uploaded yet</p>
          <PhotoCredit credit={stock} className="max-w-[12rem]" />
        </>
      )}
    </div>
  );
}
