"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import type { CalendarMonth, DayStatus } from "@/server/vehicles/calendar";

const STYLE: Record<DayStatus, string> = {
  available: "bg-accent-soft text-gray-900",
  booked: "bg-gray-200 text-gray-400 line-through",
  unavailable: "text-gray-300",
  past: "text-gray-300",
};
const LABEL: Record<DayStatus, string> = { available: "available", booked: "booked", unavailable: "not offered", past: "past" };

/** Picking dates on the calendar: where to go and which times to keep. */
export type CalendarPicker = {
  /** Page to reload with the new dates, e.g. /vehicles/<id>. */
  path: string;
  /** Other query parameters to keep (location). */
  keep: Record<string, string>;
  /** Times of day to use, "HH:MM" (from the current dates, else 10:00). */
  pickupTime: string;
  returnTime: string;
  /** Month navigation: the months before and after the ones shown, "YYYY-MM", or null at the limits. */
  prevMonth: string | null;
  nextMonth: string | null;
  /**
   * Where month arrows go when that differs from `path` (e.g. a checkout page
   * whose date changes start a new order, but paging should stay put). The
   * current dates are kept only when paging on `path` itself.
   */
  monthPath?: string;
  monthKeep?: Record<string, string>;
  /** First bookable pickup, local "YYYY-MM-DDTHH:MM"; an earlier pickup time today moves up to it. */
  earliest?: string;
  /** Longest rental in days (billed per started 24 hours). */
  maxDays?: number;
};

function addDays(date: string, n: number): string {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

/** Whole days from one date to another. */
function daysBetween(from: string, to: string): number {
  const ms = (d: string) => Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10)));
  return Math.round((ms(to) - ms(from)) / 86_400_000);
}

function pretty(date: string): string {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });
}

/**
 * Month grids showing which days this car can be rented. With `picker`, the
 * available days are buttons: the first click sets the pickup day, the second
 * the return day, and the page reloads with those dates (price and
 * availability are then re-checked on the server).
 */
export function AvailabilityCalendar({ months, selected, picker, alwaysOpen = false }: { months: CalendarMonth[]; selected?: { from: string; to: string }; picker?: CalendarPicker; /** Every future day is open (no booked days to explain). */ alwaysOpen?: boolean }) {
  const router = useRouter();
  const [start, setStart] = useState<string | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [pending, startTransition] = useTransition();
  const status = new Map(months.flatMap((m) => m.days.map((d) => [d.date, d.status] as const)));

  function go(params: Record<string, string>) {
    const query = new URLSearchParams({ ...picker!.keep, ...params });
    startTransition(() => router.push(`${picker!.path}?${query.toString()}`, { scroll: false }));
  }

  function page(month: string) {
    if (!picker) return;
    if (!picker.monthPath) return go({ ...currentDates(), cal: month });
    const query = new URLSearchParams({ ...picker.monthKeep, cal: month });
    startTransition(() => router.push(`${picker.monthPath}?${query.toString()}`, { scroll: false }));
  }

  function pick(date: string) {
    if (!picker) return;
    setMessage("");
    if (!start || date < start) {
      setStart(date);
      return;
    }
    // Every day from pickup through return must be open for this car.
    for (let d = start; d <= date; d = addDays(d, 1)) {
      if (status.get(d) !== "available") {
        setMessage(`${pretty(d)} is ${LABEL[status.get(d) ?? "unavailable"]}. Choose a range of open days.`);
        setStart(null);
        return;
      }
    }
    // A pickup earlier today than is still possible moves up to the next full hour.
    let pickupTime = picker.pickupTime;
    if (picker.earliest && `${start}T${pickupTime}` < picker.earliest) {
      if (picker.earliest.slice(0, 10) !== start) {
        setMessage(`It is too late to pick up on ${pretty(start)}. Choose a later day.`);
        setStart(null);
        return;
      }
      pickupTime = picker.earliest.slice(11, 16);
    }
    // Same day twice: a one-day rental, returned at the same time the next day.
    const sameDay = date === start;
    const returnDay = sameDay ? addDays(date, 1) : date;
    const returnTime = sameDay ? pickupTime : picker.returnTime;
    const billed = daysBetween(start, returnDay) + (returnTime > pickupTime ? 1 : 0);
    if (picker.maxDays && billed > picker.maxDays) {
      setMessage(`Rentals can be at most ${picker.maxDays} days. Choose an earlier return day.`);
      return;
    }
    setStart(null);
    go({ pickup: `${start}T${pickupTime}`, return: `${returnDay}T${returnTime}` });
  }

  const previewEnd = start && hover && hover >= start ? hover : start;
  const inPreview = (date: string) => Boolean(start && previewEnd && date >= start && date <= previewEnd);

  return (
    <div aria-busy={pending || undefined}>
      {picker && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-gray-700" role="status" aria-live="polite" data-testid="calendar-hint">
            {pending
              ? "Updating your dates…"
              : start
                ? <>Pickup <span className="font-semibold text-gray-900">{pretty(start)}</span>. Now choose your return day.</>
                : "Tap a day to set your pickup, then tap your return day."}
          </p>
          <div className="flex items-center gap-2">
            {start && (
              <button type="button" onClick={() => { setStart(null); setMessage(""); }} className="text-sm font-medium text-gray-700 underline underline-offset-4 hover:text-gray-900">
                Clear
              </button>
            )}
            <button
              type="button"
              disabled={!picker.prevMonth || pending}
              onClick={() => picker.prevMonth && page(picker.prevMonth)}
              className="flex size-9 items-center justify-center rounded-full border border-gray-300 text-gray-900 hover:border-gray-900 disabled:opacity-30"
              aria-label="Earlier months"
            >
              <ChevronLeft className="size-4" aria-hidden />
            </button>
            <button
              type="button"
              disabled={!picker.nextMonth || pending}
              onClick={() => picker.nextMonth && page(picker.nextMonth)}
              className="flex size-9 items-center justify-center rounded-full border border-gray-300 text-gray-900 hover:border-gray-900 disabled:opacity-30"
              aria-label="Later months"
            >
              <ChevronRight className="size-4" aria-hidden />
            </button>
          </div>
        </div>
      )}
      <div className={`grid gap-6 sm:grid-cols-2 transition-opacity ${pending ? "opacity-60" : ""}`}>
        {months.map((m) => (
          <div key={m.label}>
            <p className="mb-2 font-semibold text-gray-900">{m.label}</p>
            <div className="grid grid-cols-7 gap-1 text-center text-xs" role="grid" aria-label={m.label}>
              {["S", "M", "T", "W", "T", "F", "S"].map((d, i) => (
                <span key={i} aria-hidden className="py-1 text-gray-400">{d}</span>
              ))}
              {Array.from({ length: m.leadingBlanks }, (_, i) => <span key={`b${i}`} aria-hidden />)}
              {m.days.map((d) => {
                const inTrip = !start && selected && d.date >= selected.from && d.date <= selected.to;
                const picking = inPreview(d.date);
                const isStart = d.date === start;
                const label = `${pretty(d.date)}: ${LABEL[d.status]}${inTrip ? ", in your trip" : ""}${isStart ? ", pickup day" : ""}`;
                const cls = `rounded-md py-1.5 tabular-nums ${picking ? "bg-accent text-accent-contrast" : STYLE[d.status]} ${inTrip ? "ring-2 ring-accent" : ""}`;
                if (picker && d.status === "available") {
                  return (
                    <span key={d.date} role="gridcell" data-status={d.status} data-date={d.date}>
                      <button
                        type="button"
                        onClick={() => pick(d.date)}
                        onMouseEnter={() => setHover(d.date)}
                        onFocus={() => setHover(d.date)}
                        disabled={pending}
                        aria-label={label}
                        aria-pressed={isStart || undefined}
                        className={`${cls} w-full cursor-pointer font-medium transition-colors hover:ring-2 hover:ring-gray-900 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent`}
                      >
                        {d.day}
                      </button>
                    </span>
                  );
                }
                return (
                  <span key={d.date} role="gridcell" aria-label={label} data-status={d.status} data-date={d.date} className={`block ${cls}`}>
                    {d.day}
                  </span>
                );
              })}
            </div>
          </div>
        ))}
      </div>
      {message && <p className="mt-3 text-sm font-medium text-red-700" role="alert">{message}</p>}
      <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-500">
        <span className="inline-flex items-center gap-1.5"><span className="size-3 rounded bg-accent-soft" /> Available</span>
        {!alwaysOpen && <span className="inline-flex items-center gap-1.5"><span className="size-3 rounded bg-gray-200" /> Booked</span>}
        {!alwaysOpen && <span className="inline-flex items-center gap-1.5"><span className="size-3 rounded border hairline" /> Not offered</span>}
        {selected && <span className="inline-flex items-center gap-1.5"><span className="size-3 rounded ring-2 ring-accent" /> Your trip</span>}
      </p>
    </div>
  );

  /** Keep the chosen dates when only the visible months change. */
  function currentDates(): Record<string, string> {
    if (typeof window === "undefined") return {};
    const now = new URLSearchParams(window.location.search);
    const out: Record<string, string> = {};
    for (const key of ["pickup", "return"]) {
      const value = now.get(key);
      if (value) out[key] = value;
    }
    return out;
  }
}
