"use client";

import Form from "next/form";
import { ChevronDown } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { btnSecondary, inputCls } from "@/components/ui";

const TYPES = ["Sedan", "SUV", "Sports", "Luxury", "Minivan", "Van", "Truck"];
const SEATS_ERROR = "Enter a whole number from 1 to 15";
const MIN_DAILY = 30;
const MAX_DAILY = 300;
export const RADIUS_OPTIONS = [5, 10, 25, 50, 100, 200, 300, 500];
const DEFAULT_RADIUS = 25;
/** Wait this long after typing or sliding before updating results. */
const TYPING_MS = 700;
const SLIDING_MS = 350;

export type FilterValues = {
  types: string[];
  maxDaily: number;
  seats: number;
  radius: number;
  make: string;
  model: string;
  year: string;
  maxTotal: string;
  sort: string;
};

/** Collapsible filter group. */
function Section({ title, summary, defaultOpen = true, children }: { title: string; summary?: string; defaultOpen?: boolean; children: ReactNode }) {
  return (
    <details open={defaultOpen} className="group/section border-b hairline py-4 first:pt-0 last:border-b-0">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-md text-[0.95rem] font-semibold text-gray-900 marker:hidden focus-visible:outline-2 focus-visible:outline-offset-4 [&::-webkit-details-marker]:hidden">
        <span>{title}</span>
        <span className="flex items-center gap-2 font-normal">
          {summary && <span className="text-[0.78rem] text-gray-500">{summary}</span>}
          <ChevronDown className="size-4 text-gray-500 transition-transform duration-500 ease-[var(--ease-luxe)] group-open/section:rotate-180" aria-hidden />
        </span>
      </summary>
      <div className="pt-3">{children}</div>
    </details>
  );
}

const chip =
  "inline-block rounded-full border border-gray-300 px-3.5 py-1.5 text-sm text-gray-700 transition-all duration-300 hover:border-gray-900 peer-checked:border-accent peer-checked:bg-accent peer-checked:text-accent-contrast peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent";

/**
 * Result filters. A GET form so filters stay in the URL; the server
 * re-validates everything. Every change updates the results on its own:
 * choices right away, sliders and typed values after a short pause. The seats
 * control restores the last valid value when given 0, 16, 2.5 or other
 * invalid input (TC-FR04) and then does not search.
 */
export function FiltersPanel({
  base,
  values,
  errors,
}: {
  base: { location: string; pickup: string; ret: string };
  values: FilterValues;
  errors: Partial<Record<string, string>>;
}) {
  const form = useRef<HTMLFormElement>(null);
  const timer = useRef<number | undefined>(undefined);
  const [seatsText, setSeatsText] = useState(String(values.seats));
  const [lastValidSeats, setLastValidSeats] = useState(values.seats);
  const [seatsError, setSeatsError] = useState(errors.seats ?? "");
  const [maxDaily, setMaxDaily] = useState(values.maxDaily);
  const [types, setTypes] = useState<string[]>(values.types);
  const [radius, setRadius] = useState(values.radius);
  // Bumped to search after React has rendered the new control values.
  const [pending, setPending] = useState(0);
  const rejectedSeats = useRef(false);

  useEffect(() => {
    if (pending) form.current?.requestSubmit();
  }, [pending]);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  /** Search now, or after `delay` ms of no further changes. */
  function apply(delay = 0) {
    window.clearTimeout(timer.current);
    if (delay === 0) setPending((n) => n + 1);
    else timer.current = window.setTimeout(() => setPending((n) => n + 1), delay);
  }

  function commitSeats(text: string) {
    if (/^\d+$/.test(text.trim()) && Number(text) >= 1 && Number(text) <= 15) {
      const next = Number(text);
      setSeatsText(String(next));
      setSeatsError("");
      rejectedSeats.current = false;
      if (next !== lastValidSeats) {
        setLastValidSeats(next);
        apply();
      }
    } else {
      rejectedSeats.current = true;
      setSeatsText(String(lastValidSeats));
      setSeatsError(SEATS_ERROR);
    }
  }
  function stepSeats(delta: number) {
    const next = Math.min(15, Math.max(1, lastValidSeats + delta));
    setLastValidSeats(next);
    setSeatsText(String(next));
    setSeatsError("");
    rejectedSeats.current = false;
    apply(SLIDING_MS);
  }

  /** Back to no filters (default radius), then search. */
  function clearAll() {
    setTypes([]);
    setMaxDaily(MAX_DAILY);
    setLastValidSeats(1);
    setSeatsText("1");
    setSeatsError("");
    setRadius(DEFAULT_RADIUS);
    for (const name of ["maxTotal", "make", "model", "year"]) {
      const field = form.current?.elements.namedItem(name);
      if (field instanceof HTMLInputElement) field.value = "";
    }
    apply();
  }

  const stepBtn = "flex size-10 items-center justify-center rounded-full border border-gray-300 text-lg text-gray-900 hover:border-gray-900 disabled:opacity-40";
  const specific = [values.make, values.model, values.year].filter(Boolean).join(" ");
  const radiusChoices = RADIUS_OPTIONS.includes(radius) ? RADIUS_OPTIONS : [...RADIUS_OPTIONS, radius].sort((a, b) => a - b);

  return (
    <Form
      ref={form}
      action="/search"
      scroll={false}
      noValidate
      aria-label="Filters"
      data-testid="filters-form"
      onSubmit={(e) => {
        if (rejectedSeats.current) {
          e.preventDefault();
          rejectedSeats.current = false;
        }
      }}
    >
      <input type="hidden" name="location" value={base.location} />
      <input type="hidden" name="pickup" value={base.pickup} />
      <input type="hidden" name="return" value={base.ret} />
      <input type="hidden" name="sort" value={values.sort} />
      {/* Enter in a text field searches right away. */}
      <button type="submit" className="sr-only" tabIndex={-1}>Update results</button>

      <Section title="Vehicle type" summary={types.length ? `${types.length} selected` : "All"}>
        <fieldset>
          <legend className="sr-only">Vehicle type</legend>
          <div className="flex flex-wrap gap-2">
            {TYPES.map((t) => (
              <label key={t} className="cursor-pointer">
                <input
                  type="checkbox"
                  name="type"
                  value={t}
                  checked={types.includes(t)}
                  onChange={(e) => {
                    setTypes((cur) => (e.target.checked ? [...cur, t] : cur.filter((x) => x !== t)));
                    apply();
                  }}
                  className="peer sr-only"
                />
                <span className={chip}>{t}</span>
              </label>
            ))}
          </div>
        </fieldset>
      </Section>

      <Section title="Price" summary={maxDaily === MAX_DAILY ? "Any" : `≤ $${maxDaily}/day`}>
        <label htmlFor="maxDaily" className="flex items-baseline justify-between text-sm text-gray-700">
          Max per day
          <output htmlFor="maxDaily" className="font-display text-lg tabular-nums text-gray-900">
            ${maxDaily}{maxDaily === MAX_DAILY ? "+" : ""}
          </output>
        </label>
        <input
          id="maxDaily" name="maxDaily" type="range" min={MIN_DAILY} max={MAX_DAILY} step={10}
          value={maxDaily}
          onChange={(e) => {
            setMaxDaily(Number(e.target.value));
            apply(SLIDING_MS);
          }}
          className="mt-2 w-full"
          aria-describedby="maxDaily-hint"
        />
        <p id="maxDaily-hint" className="sr-only">Per day, before fees.{maxDaily === MAX_DAILY ? " No limit." : ""}</p>
        {errors.maxDaily && <p className="mt-1 text-sm font-medium text-red-700">{errors.maxDaily}</p>}

        <label htmlFor="maxTotal" className="mb-1.5 mt-4 block text-sm text-gray-700">Trip budget (total, $)</label>
        <input id="maxTotal" name="maxTotal" inputMode="numeric" defaultValue={values.maxTotal} placeholder="No limit" onChange={() => apply(TYPING_MS)} className={inputCls} aria-invalid={errors.maxTotal ? true : undefined} />
        {errors.maxTotal && <p className="mt-1 text-sm font-medium text-red-700">{errors.maxTotal}</p>}
      </Section>

      <Section title="Seats" summary={lastValidSeats > 1 ? `${lastValidSeats}+` : "Any"}>
        <label htmlFor="seats" className="mb-1.5 block text-sm text-gray-700">Minimum seats</label>
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => stepSeats(-1)} disabled={lastValidSeats <= 1} className={stepBtn} aria-label="Fewer seats">−</button>
          <input
            id="seats" name="seats" inputMode="numeric" value={seatsText}
            onChange={(e) => setSeatsText(e.target.value)}
            onBlur={(e) => commitSeats(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                commitSeats(e.currentTarget.value);
              }
            }}
            aria-invalid={seatsError ? true : undefined}
            aria-describedby="seats-error"
            className={`${inputCls} w-20 text-center font-display text-lg`}
          />
          <button type="button" onClick={() => stepSeats(1)} disabled={lastValidSeats >= 15} className={stepBtn} aria-label="More seats">+</button>
        </div>
        <p id="seats-error" role="status" className="mt-1 min-h-5 text-sm font-medium text-red-700">{seatsError}</p>
      </Section>

      <Section title="Distance" summary={`Within ${radius} mi`}>
        <fieldset>
          <legend className="mb-2 block text-sm text-gray-700">Search radius</legend>
          <div className="flex flex-wrap gap-2">
            {radiusChoices.map((r) => (
              <label key={r} className="cursor-pointer">
                <input
                  type="radio"
                  name="radius"
                  value={r}
                  checked={radius === r}
                  onChange={() => {
                    setRadius(r);
                    apply();
                  }}
                  className="peer sr-only"
                />
                <span className={chip}>{r} mi</span>
              </label>
            ))}
          </div>
        </fieldset>
        {errors.radius && <p className="mt-1 text-sm font-medium text-red-700">{errors.radius}</p>}
      </Section>

      <Section title="Specific vehicle" summary={specific || "Optional"} defaultOpen={Boolean(specific) || Boolean(errors.year)}>
        <fieldset className="space-y-2">
          <legend className="sr-only">Specific vehicle (optional)</legend>
          <input name="make" defaultValue={values.make} placeholder="Make, e.g. Toyota" aria-label="Make" onChange={() => apply(TYPING_MS)} className={inputCls} />
          <input name="model" defaultValue={values.model} placeholder="Model, e.g. Camry" aria-label="Model" onChange={() => apply(TYPING_MS)} className={inputCls} />
          <input name="year" inputMode="numeric" defaultValue={values.year} placeholder="Year, e.g. 2024" aria-label="Year" onChange={() => apply(TYPING_MS)} className={inputCls} aria-invalid={errors.year ? true : undefined} />
          {errors.year && <p className="text-sm font-medium text-red-700">{errors.year}</p>}
        </fieldset>
      </Section>

      <div className="sticky bottom-0 -mx-1 flex items-center gap-3 border-t hairline bg-surface px-1 pb-1 pt-4 lg:bg-white">
        <p className="flex-1 text-xs text-gray-500" aria-live="polite">Results update as you change filters.</p>
        <button type="button" onClick={clearAll} className={btnSecondary}>Clear all</button>
      </div>
    </Form>
  );
}
