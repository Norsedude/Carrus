"use client";

import Form from "next/form";
import { ChevronDown } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { FuelIcon } from "@/components/fuel";
import { btnSecondary, inputCls } from "@/components/ui";
import { FUEL_LABELS, FUEL_TYPES } from "@/lib/fuel";
import { ANY_RADIUS_MILES, DEFAULT_RADIUS_MILES as DEFAULT_RADIUS, MAX_RADIUS_MILES, RADIUS_OPTIONS, RADIUS_STOPS, isAnyRadius, radiusParam } from "@/lib/radius";

const TYPES = ["Sedan", "SUV", "Sports", "Luxury", "Minivan", "Van", "Truck"];
const SEATS_ERROR = "Enter a whole number from 1 to 15";
const MIN_DAILY = 30;
/** Top of the price slider: "$300+", no daily limit. */
const MAX_DAILY = 300;
/** Typed daily limits can go past the slider (matches the server's limit). */
const MAX_DAILY_TYPED = 10_000;
const DAILY_ERROR = `Enter a whole dollar amount from $1 to $${MAX_DAILY_TYPED.toLocaleString("en-US")}, or leave it empty for no limit`;
const RADIUS_ERROR = `Enter whole miles from 1 to ${MAX_RADIUS_MILES}, or leave it empty for any distance`;
/** Wait this long after typing or sliding before updating results. */
const TYPING_MS = 700;
const SLIDING_MS = 350;

/** A typed amount: empty or "any" is no limit (null), else a whole number 1..max. */
function parseAmount(text: string, max: number): number | null | "invalid" {
  const t = text.trim().replace(/^\$/, "").replace(/,/g, "");
  if (t === "" || t.toLowerCase() === "any") return null;
  if (!/^\d+$/.test(t)) return "invalid";
  const n = Number(t);
  return n >= 1 && n <= max ? n : "invalid";
}

/** Small text box next to a slider for typing an exact value. */
function AmountField({
  id, label, text, error, prefix, suffix, placeholder, onType, onBlur,
}: {
  id: string; label: string; text: string; error: string; prefix?: string; suffix: string; placeholder: string;
  onType: (text: string) => void; onBlur: () => void;
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <label htmlFor={id} className="whitespace-nowrap text-sm text-gray-700">{label}</label>
      <span className="flex items-center gap-1.5 text-sm text-gray-500">
        {prefix && <span aria-hidden>{prefix}</span>}
        <input
          id={id} inputMode="numeric" autoComplete="off" value={text} placeholder={placeholder}
          onChange={(e) => onType(e.target.value)}
          onBlur={onBlur}
          aria-invalid={error ? true : undefined}
          aria-describedby={`${id}-error`}
          className={`${inputCls} w-24 py-1.5 text-right font-display text-base tabular-nums`}
        />
        <span aria-hidden>{suffix}</span>
      </span>
    </div>
  );
}

export type FilterValues = {
  types: string[];
  /** Fuel types (gas, hybrid, electric); empty means any. */
  fuels: string[];
  /** Null: no daily limit. */
  maxDaily: number | null;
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
const chipButton =
  "cursor-pointer rounded-full border border-gray-300 px-3.5 py-1.5 text-sm text-gray-700 transition-all duration-300 hover:border-gray-900 aria-pressed:border-accent aria-pressed:bg-accent aria-pressed:text-accent-contrast focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";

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
  const [dailyText, setDailyText] = useState(values.maxDaily === null ? "" : String(values.maxDaily));
  const [dailyError, setDailyError] = useState(errors.maxDaily ?? "");
  const [types, setTypes] = useState<string[]>(values.types);
  const [fuels, setFuels] = useState<string[]>(values.fuels);
  const [radius, setRadius] = useState(values.radius);
  const [radiusText, setRadiusText] = useState(isAnyRadius(values.radius) ? "" : String(values.radius));
  const [radiusError, setRadiusError] = useState(errors.radius ?? "");
  // Bumped to search after React has rendered the new control values.
  const [pending, setPending] = useState(0);
  const rejectedSeats = useRef(false);

  useEffect(() => {
    if (!pending) return;
    form.current?.requestSubmit();
    // New results start at the top of the page. The sidebar is sticky (a
    // drawer on phones), so the filter being edited stays in view and focused.
    if (window.scrollY > 0) {
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      window.scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" });
    }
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

  /** Slider: snaps to its $10 steps; the top is "$300+", no limit. */
  function slideDaily(value: number) {
    const next = value >= MAX_DAILY ? null : value;
    setMaxDaily(next);
    setDailyText(next === null ? "" : String(next));
    setDailyError("");
    apply(SLIDING_MS);
  }
  /** Typed: any whole dollar amount, used exactly; empty means no limit. */
  function typeDaily(text: string) {
    setDailyText(text);
    const next = parseAmount(text, MAX_DAILY_TYPED);
    if (next === "invalid") return setDailyError(DAILY_ERROR);
    setDailyError("");
    if (next !== maxDaily) {
      setMaxDaily(next);
      apply(TYPING_MS);
    }
  }

  /** Slider: snaps to its stops; the top is "500+", any distance. */
  function slideRadius(miles: number) {
    setRadius(miles);
    setRadiusText(isAnyRadius(miles) ? "" : String(miles));
    setRadiusError("");
    apply(SLIDING_MS);
  }
  function pickRadius(miles: number) {
    setRadius(miles);
    setRadiusText(String(miles));
    setRadiusError("");
    apply();
  }
  /** Typed: any whole number of miles up to 500; empty means any distance. */
  function typeRadius(text: string) {
    setRadiusText(text);
    const next = parseAmount(text, MAX_RADIUS_MILES);
    if (next === "invalid") return setRadiusError(RADIUS_ERROR);
    setRadiusError("");
    const miles = next ?? ANY_RADIUS_MILES;
    if (miles !== radius) {
      setRadius(miles);
      apply(TYPING_MS);
    }
  }

  /** Back to no filters (default radius), then search. */
  function clearAll() {
    setTypes([]);
    setFuels([]);
    setMaxDaily(null);
    setDailyText("");
    setDailyError("");
    setLastValidSeats(1);
    setSeatsText("1");
    setSeatsError("");
    setRadius(DEFAULT_RADIUS);
    setRadiusText(String(DEFAULT_RADIUS));
    setRadiusError("");
    for (const name of ["maxTotal", "make", "model", "year"]) {
      const field = form.current?.elements.namedItem(name);
      if (field instanceof HTMLInputElement) field.value = "";
    }
    apply();
  }

  const stepBtn = "flex size-10 items-center justify-center rounded-full border border-gray-300 text-lg text-gray-900 hover:border-gray-900 disabled:opacity-40";
  const specific = [values.make, values.model, values.year].filter(Boolean).join(" ");
  // A radius typed into the URL (e.g. 12) gets its own slider stop.
  const stops = RADIUS_STOPS.includes(radius) ? RADIUS_STOPS : [...RADIUS_STOPS, radius].sort((a, b) => a - b);
  const stopIndex = stops.indexOf(radius);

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

      <Section title="Fuel type" summary={fuels.length ? fuels.map((f) => FUEL_LABELS[f as keyof typeof FUEL_LABELS]?.replace(" (EV)", "") ?? f).join(", ") : "All"}>
        <fieldset>
          <legend className="sr-only">Fuel type</legend>
          <div className="flex flex-wrap gap-2">
            {FUEL_TYPES.map((f) => (
              <label key={f} className="cursor-pointer">
                <input
                  type="checkbox"
                  name="fuel"
                  value={f}
                  checked={fuels.includes(f)}
                  onChange={(e) => {
                    setFuels((cur) => (e.target.checked ? [...cur, f] : cur.filter((x) => x !== f)));
                    apply();
                  }}
                  className="peer sr-only"
                  data-testid={`filter-fuel-${f}`}
                />
                <span className={`${chip} inline-flex items-center gap-1.5`}><FuelIcon fuel={f} className="size-3.5" />{f === "electric" ? "Electric (EV)" : f === "hybrid" ? "Hybrid" : "Gas"}</span>
              </label>
            ))}
          </div>
          {errors.fuel && <p className="mt-1.5 text-sm font-medium text-red-700">{errors.fuel}</p>}
        </fieldset>
      </Section>

      <Section title="Price" summary={maxDaily === null ? "Any" : `≤ $${maxDaily}/day`}>
        <input type="hidden" name="maxDaily" value={maxDaily === null ? "any" : String(maxDaily)} />
        <AmountField
          id="maxDaily" label="Max per day" text={dailyText} error={dailyError} prefix="$" suffix="/day" placeholder={`${MAX_DAILY}+`}
          onType={typeDaily}
          onBlur={() => dailyError && setDailyText(maxDaily === null ? "" : String(maxDaily))}
        />
        <input
          id="maxDaily-slider" type="range" min={MIN_DAILY} max={MAX_DAILY} step={10}
          value={Math.min(MAX_DAILY, Math.max(MIN_DAILY, maxDaily ?? MAX_DAILY))}
          onChange={(e) => slideDaily(Number(e.target.value))}
          aria-label="Max per day slider"
          aria-valuetext={maxDaily === null ? "No daily limit" : `Up to $${maxDaily} per day`}
          className="mt-2 w-full"
        />
        <div className="mt-1 flex justify-between text-xs text-gray-500" aria-hidden>
          <span>${MIN_DAILY}</span>
          <span>${MAX_DAILY}+</span>
        </div>
        <p id="maxDaily-error" role="status" className="mt-1 text-sm font-medium text-red-700 empty:hidden">{dailyError}</p>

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

      <Section title="Distance" summary={isAnyRadius(radius) ? "Any distance" : `Within ${radius} mi`}>
        <input type="hidden" name="radius" value={radiusParam(radius)} />
        <AmountField
          id="radius" label="Search radius" text={radiusText} error={radiusError} suffix="mi" placeholder={`${MAX_RADIUS_MILES}+`}
          onType={typeRadius}
          onBlur={() => radiusError && setRadiusText(isAnyRadius(radius) ? "" : String(radius))}
        />
        <input
          id="radius-slider" type="range" min={0} max={stops.length - 1} step={1}
          value={stopIndex}
          onChange={(e) => slideRadius(stops[Number(e.target.value)])}
          aria-label="Search radius slider"
          aria-valuetext={isAnyRadius(radius) ? `Any distance, more than ${MAX_RADIUS_MILES} miles` : `Within ${radius} miles`}
          className="mt-2 w-full"
        />
        <div className="mt-1 flex justify-between text-xs text-gray-500" aria-hidden>
          <span>{stops[0]} mi</span>
          <span>{MAX_RADIUS_MILES}+ mi</span>
        </div>
        <div role="group" aria-label="Quick radius choices" className="mt-3 flex flex-wrap gap-2">
          {RADIUS_OPTIONS.map((r) => (
            <button
              key={r}
              type="button"
              aria-pressed={radius === r}
              onClick={() => pickRadius(r)}
              className={chipButton}
            >
              {r} mi
            </button>
          ))}
        </div>
        <p id="radius-error" role="status" className="mt-1 text-sm font-medium text-red-700 empty:hidden">{radiusError}</p>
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
