import { FUEL_LABELS } from "@/lib/fuel";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { TripWeather } from "@/components/trip-weather";
import { ArrowUpDown, Bookmark, ChevronDown, MapPin } from "lucide-react";
import { saveSearchAction } from "@/app/actions/account";
import { CompareHint, CompareTray } from "@/components/compare";
import { FilterSidebar } from "@/components/filter-sidebar";
import { FiltersPanel } from "@/components/filters-panel";
import { EmptySearchArt } from "@/components/illustrations";
import { SearchForm } from "@/components/search-form";
import { Notice, btnSecondary, cardCls, eyebrowCls } from "@/components/ui";
import { VehicleCard } from "@/components/vehicle-card";
import { getNow } from "@/lib/clock";
import { DEFAULT_RADIUS_MILES, isAnyRadius } from "@/lib/radius";
import { serverEnv } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import { formatDateTime } from "@/lib/time";
import { enabledAdapters, runSearch } from "@/server/search/service";
import { SORT_OPTIONS, type SortOption } from "@/server/search/types";
import { ensureLocation } from "@/server/search/geocode";
import { validateSearch, type RawParams } from "@/server/search/validator";

export const metadata: Metadata = { title: "Search results" };

const SORT_CHIPS: Record<SortOption, string> = {
  total_asc: "Lowest total",
  total_desc: "Highest total",
  daily_asc: "Lowest daily rate",
  daily_desc: "Highest daily rate",
  distance_asc: "Closest",
  year_desc: "Newest",
  seats_desc: "Most seats",
};
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
/** One-off flags that should not stick to links or saved searches. */
const TRANSIENT = new Set(["page", "saved", "external"]);
const SAVED_NOTES: Record<string, { tone: "success" | "warning" | "error"; text: string }> = {
  yes: { tone: "success", text: "Search saved. Find it under Account → Saved searches." },
  full: { tone: "warning", text: "You have 20 saved searches. Delete one in your account to save another." },
  error: { tone: "error", text: "That search could not be saved. Try again." },
};

export default async function SearchPage({ searchParams }: { searchParams: Promise<RawParams> }) {
  const raw = await searchParams;
  await ensureLocation(raw.location);
  const validation = validateSearch(raw, getNow());
  const entered = { location: one(raw.location), pickup: one(raw.pickup), return: one(raw.return) };
  const searchFilters = Object.fromEntries(Object.entries(raw).filter(
    (entry): entry is [string, string | string[]] =>
      entry[1] !== undefined && !Object.hasOwn(entered, entry[0]) && !TRANSIENT.has(entry[0]),
  ));
  const filterErrors = validation.ok ? {} : validation.fieldErrors;
  const coreInvalid = !validation.ok && (filterErrors.location || filterErrors.pickup || filterErrors.return);

  if (!validation.ok && coreInvalid) {
    return (
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-10 sm:px-6">
        <p className={eyebrowCls}>Search</p>
        <h1 className="mt-4 text-5xl text-gray-900">Search vehicles</h1>
        <div className="mt-8">
          <SearchForm defaults={entered} errors={filterErrors} hidden={searchFilters} />
        </div>
      </main>
    );
  }

  // Filter-only errors: fall back to the valid core search so results stay visible.
  const effective = validation.ok
    ? validation
    : validateSearch({ location: raw.location, pickup: raw.pickup, return: raw.return }, getNow());
  if (!effective.ok) return null;
  const criteria = effective.criteria;

  const db = await createClient();
  const result = await runSearch(criteria, enabledAdapters(db, serverEnv().PROVIDER_MODE));
  const trip = { pickup: criteria.pickupLocal, ret: criteria.returnLocal, location: criteria.locationLabel, radius: criteria.radiusMiles };

  const savedQuery = (() => {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(raw)) {
      if (TRANSIENT.has(key) || value === undefined) continue;
      for (const v of Array.isArray(value) ? value : [value]) params.append(key, v);
    }
    return params.toString();
  })();
  const hrefWith = (changes: Record<string, string>) => {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(raw)) {
      if (key in changes || TRANSIENT.has(key) || value === undefined) continue;
      for (const v of Array.isArray(value) ? value : [value]) params.append(key, v);
    }
    for (const [key, value] of Object.entries(changes)) params.set(key, value);
    return `/search?${params.toString()}`;
  };

  const applied: string[] = [];
  if (criteria.vehicleTypes.length) applied.push(criteria.vehicleTypes.join(", "));
  if (criteria.fuelTypes.length) applied.push(criteria.fuelTypes.map((f) => FUEL_LABELS[f]).join(", "));
  if (criteria.maxDailyCents !== undefined) applied.push(`Up to $${criteria.maxDailyCents / 100}/day`);
  if (criteria.minPassengers > 1) applied.push(`${criteria.minPassengers}+ seats`);
  if (criteria.maxTotalCents !== undefined) applied.push(`Trip total up to $${criteria.maxTotalCents / 100}`);
  if (criteria.make) applied.push(`Make: ${criteria.make}`);
  if (criteria.model) applied.push(`Model: ${criteria.model}`);
  if (criteria.year) applied.push(`Year: ${criteria.year}`);
  applied.push(isAnyRadius(criteria.radiusMiles) ? "Any distance" : `Within ${criteria.radiusMiles} miles`);
  const days = result.listings[0]?.price.billableDays;
  const activeCount =
    criteria.vehicleTypes.length +
    criteria.fuelTypes.length +
    [criteria.maxDailyCents, criteria.maxTotalCents, criteria.make, criteria.model, criteria.year].filter((v) => v !== undefined && v !== "").length +
    (criteria.minPassengers > 1 ? 1 : 0) +
    (criteria.radiusMiles !== DEFAULT_RADIUS_MILES ? 1 : 0);

  return (
    <main className="mx-auto w-full max-w-[2400px] flex-1 px-4 py-8 sm:px-6 lg:px-8">
      <h1 className="sr-only">Vehicles near {criteria.locationLabel}</h1>
      <SearchForm defaults={{ location: criteria.locationLabel, pickup: criteria.pickupLocal, return: criteria.returnLocal }} hidden={searchFilters} />
      <div className="mt-5 flex flex-wrap items-center justify-between gap-x-6 gap-y-1 text-[0.92rem]">
        <p className="flex items-center gap-2 text-gray-900">
          <MapPin className="size-4 shrink-0 text-gray-500" aria-hidden />
          <span>
            {criteria.locationLabel} · {formatDateTime(criteria.pickupAt, criteria.timeZone)} to {formatDateTime(criteria.returnAt, criteria.timeZone)}
            {days ? ` · ${days} day${days === 1 ? "" : "s"}` : ""}
          </span>
        </p>

      </div>
      <div className="mt-4">
        <Suspense fallback={null}>
          <TripWeather point={criteria.coordinates} pickupAt={criteria.pickupAt} returnAt={criteria.returnAt} timeZone={criteria.timeZone} placeLabel={criteria.locationLabel} compact />
        </Suspense>
      </div>

      <div className="mt-8 flex flex-col gap-6 lg:grid lg:grid-cols-[auto_1fr] lg:gap-8">
        <FilterSidebar activeCount={activeCount}>
          <FiltersPanel
            // Kept across filter changes (they apply as you type); a new place or dates start fresh.
            key={`${criteria.locationLabel}|${criteria.pickupLocal}|${criteria.returnLocal}`}
            base={{ location: criteria.locationLabel, pickup: criteria.pickupLocal, ret: criteria.returnLocal }}
            values={{
              types: criteria.vehicleTypes,
              fuels: criteria.fuelTypes,
              maxDaily: criteria.maxDailyCents !== undefined ? criteria.maxDailyCents / 100 : null,
              seats: criteria.minPassengers,
              radius: criteria.radiusMiles,
              make: criteria.make ?? "",
              model: criteria.model ?? "",
              year: criteria.year ? String(criteria.year) : "",
              maxTotal: criteria.maxTotalCents !== undefined ? String(criteria.maxTotalCents / 100) : "",
              sort: criteria.sort,
            }}
            errors={filterErrors}
          />
        </FilterSidebar>

        <section key={JSON.stringify(raw)} aria-labelledby="results-heading" className="page-enter min-w-0 space-y-4">
          <div>
            <div className="flex flex-wrap items-end justify-between gap-3">
              <h2 id="results-heading" className="text-4xl text-gray-900 sm:text-5xl" data-testid="result-count">
                {result.resultCount} vehicle{result.resultCount === 1 ? "" : "s"} found
              </h2>
              <form action={saveSearchAction}>
                <input type="hidden" name="query" value={savedQuery} />
                <input type="hidden" name="name" value={`${criteria.locationLabel}${criteria.vehicleTypes.length ? ` · ${criteria.vehicleTypes.join(", ")}` : ""}`} />
                <button type="submit" className="inline-flex items-center gap-2 rounded-full border border-gray-300 px-4 py-2 text-sm text-gray-700 hover:border-gray-900 hover:text-gray-900">
                  <Bookmark className="size-4" aria-hidden /> Save search
                </button>
              </form>
            </div>
            <ul className="mt-3 flex flex-wrap gap-1.5" aria-label="Applied filters">
              {applied.map((a) => (
                <li key={a} className="rounded-full bg-accent-soft px-3 py-1 text-[0.8rem] text-accent">{a}</li>
              ))}
            </ul>
          </div>

          {/* Sort starts folded to one button showing the current order; open it to pick another. */}
          <details className="group/sort" data-testid="sort-panel">
            <summary className="inline-flex cursor-pointer list-none items-center gap-2 rounded-full border border-gray-300 px-4 py-1.5 text-[0.88rem] text-gray-700 hover:border-gray-900 hover:text-gray-900 focus-visible:outline-2 focus-visible:outline-offset-2 [&::-webkit-details-marker]:hidden">
              <ArrowUpDown className="size-4" aria-hidden />
              <span className="group-open/sort:hidden">
                Sort: <span className="font-medium text-gray-900">{SORT_CHIPS[criteria.sort]}</span>
              </span>
              <span className="hidden group-open/sort:inline">Hide sort options</span>
              <ChevronDown className="size-4 transition-transform duration-300 group-open/sort:rotate-180" aria-hidden />
            </summary>
            <nav aria-label="Sort results" className="mt-3 flex flex-wrap items-center gap-2.5">
              {SORT_OPTIONS.map((option) => {
                const active = criteria.sort === option;
                return (
                  <Link
                    key={option}
                    href={hrefWith({ sort: option })}
                    aria-current={active ? "true" : undefined}
                    className={`rounded-full border px-4 py-1.5 text-[0.88rem] focus-visible:outline-2 focus-visible:outline-offset-2 ${
                      active ? "border-accent bg-accent font-medium text-accent-contrast" : "border-gray-300 text-gray-700 hover:border-gray-900 hover:text-gray-900"
                    }`}
                  >
                    {SORT_CHIPS[option]}
                  </Link>
                );
              })}
            </nav>
          </details>

          {!validation.ok && (
            <Notice tone="warning" title="Some filters were not applied">
              {Object.values(filterErrors).join(" ")}
            </Notice>
          )}
          {result.allSourcesFailed && (
            <Notice tone="error" title="We couldn't reach any rental source">
              This is a problem on our side, not an empty result. Please try the search again in a moment.
            </Notice>
          )}
          {!result.allSourcesFailed && result.unavailableSources.length > 0 && (
            <Notice tone="warning" title="Some sources did not respond">
              Results below are complete for the sources that answered. Not included:{" "}
              {result.unavailableSources.map((s) => s.providerName).join(", ")}.
            </Notice>
          )}
          {result.warnings.map((w) => (
            <Notice key={w} tone="info">{w}</Notice>
          ))}
          {SAVED_NOTES[one(raw.saved)] && <Notice tone={SAVED_NOTES[one(raw.saved)].tone}>{SAVED_NOTES[one(raw.saved)].text}</Notice>}
          {one(raw.external) === "unavailable" && (
            <Notice tone="warning">That provider offer could not be checked right now. No demo checkout was started.</Notice>
          )}

          {!result.allSourcesFailed && result.resultCount === 0 && (
            <div className={`${cardCls} flex flex-col items-center p-10 text-center`} data-testid="empty-results">
              <EmptySearchArt className="h-32 w-56 text-gray-900" />
              <h3 className="mt-6 text-2xl text-gray-900">No vehicles match your filters</h3>
              <p className="mt-2 max-w-md text-gray-600">
                Try different dates, a wider radius, or fewer filters. Vehicles already reserved for these dates are not shown.
              </p>
            </div>
          )}

          {result.resultCount > 0 && <CompareHint trip={{ pickup: trip.pickup, ret: trip.ret, location: trip.location }} />}
          <ul className="grid gap-4 [grid-template-columns:repeat(auto-fill,minmax(min(100%,38rem),1fr))]">
            {result.listings.map((listing) => (
              <VehicleCard key={listing.id} listing={listing} trip={trip} />
            ))}
          </ul>

          {result.pageCount > 1 && (
            <nav aria-label="Result pages" className="flex items-center justify-between">
              {result.page > 1 ? <Link className={btnSecondary} href={hrefWith({ page: String(result.page - 1) })}>Previous</Link> : <span />}
              <span className="text-[0.95rem] text-gray-600">Page {result.page} of {result.pageCount}</span>
              {result.page < result.pageCount ? <Link className={btnSecondary} href={hrefWith({ page: String(result.page + 1) })}>Next</Link> : <span />}
            </nav>
          )}

          <CompareTray />
        </section>
      </div>
    </main>
  );
}
