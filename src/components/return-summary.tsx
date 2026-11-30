import { Notice, cardCls } from "@/components/ui";
import { formatCents } from "@/lib/money";
import { formatDateTime } from "@/lib/time";
import { conditionChanges } from "@/server/inspections/fees";
import type { BookingCharge, InspectionView } from "@/server/inspections/service";

const KIND_LABEL: Record<BookingCharge["kind"], string> = { fuel: "Fuel fee", cleaning: "Cleaning fee" };
const STATUS_LABEL: Record<BookingCharge["status"], string> = { charged: "Charged", on_hold: "On hold (disputed)", reversed: "Reversed" };

/**
 * After a return (F7): the changes since pickup, each fee with its reason and
 * status, and the total charged. Shown to the customer and the partner.
 * Fees that are on hold or reversed are not counted in the total.
 */
export function ReturnSummary({
  rentalTotalCents,
  returnedAt,
  charges,
  pickup,
  returned,
  timeZone,
  audience,
}: {
  rentalTotalCents: number;
  returnedAt: string | null;
  charges: BookingCharge[];
  pickup?: InspectionView;
  returned?: InspectionView;
  timeZone: string;
  audience: "customer" | "partner";
}) {
  const collected = charges.filter((c) => c.status === "charged").reduce((sum, c) => sum + c.amountCents, 0);
  const changes = pickup && returned ? conditionChanges(pickup, returned) : [];
  return (
    <section className={`${cardCls} space-y-3 p-5`} aria-labelledby="return-summary-heading" data-testid="return-summary">
      <h2 id="return-summary-heading" className="text-xl">{charges.length > 0 ? "Completed, fees applied" : "Completed"}</h2>
      {returnedAt && <p className="text-sm text-gray-700">Returned on {formatDateTime(returnedAt, timeZone)}.</p>}
      {changes.length > 0 ? (
        <div className="text-sm text-gray-800">
          <p className="font-medium">Changes since pickup</p>
          <ul className="mt-1 list-disc pl-5" data-testid="return-changes">
            {changes.map((c) => <li key={c}>{c}</li>)}
          </ul>
        </div>
      ) : (
        <p className="text-sm text-gray-700">No differences from the pickup record.</p>
      )}
      {charges.length === 0 ? (
        <Notice tone="success">No additional charges.</Notice>
      ) : (
        <ul className="divide-y hairline text-sm" data-testid="return-charges">
          {charges.map((c) => (
            <li key={c.kind} className="flex flex-wrap items-baseline justify-between gap-2 py-2">
              <span>
                <span className="font-medium text-gray-900">{KIND_LABEL[c.kind]}</span>
                <span className="block text-gray-600">{c.reason}</span>
              </span>
              <span className={c.status === "charged" ? "font-medium text-gray-900" : "text-gray-500 line-through"}>
                {formatCents(c.amountCents)} · {STATUS_LABEL[c.status]}
              </span>
            </li>
          ))}
        </ul>
      )}
      <p className="flex justify-between border-t hairline pt-3 text-sm font-semibold text-gray-900" data-testid="total-charged">
        <span>Total charged</span>
        <span>{formatCents(rentalTotalCents + collected)}</span>
      </p>
      {audience === "customer" && charges.length > 0 && (
        <p className="text-xs text-gray-600">Compare the pickup and return photos below. You can dispute a fee within 7 days of the return.</p>
      )}
    </section>
  );
}
