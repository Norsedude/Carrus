"use client";

import dynamic from "next/dynamic";
import { Fuel, MapPin, Plus, Trash2, Zap } from "lucide-react";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { inputCls } from "@/components/ui";
import { efficiencyFor, estimateTrip } from "@/lib/trip-costs";

const TripMap = dynamic(() => import("@/components/trip-map").then((m) => m.TripMap), {
  ssr: false,
  loading: () => <div className="h-72 w-full animate-pulse rounded-2xl bg-gray-100" />,
});

type Place = { label: string; lat: number; lng: number };
type Rates = { metro: string; gas: number; homeKwh: number; fastKwh: number; asOf: string };

const money = (cents: number) => `$${(cents / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

function useStoredStops(key: string): [Place[], (next: Place[]) => void] {
  const read = () => {
    try {
      return window.localStorage.getItem(key) ?? "[]";
    } catch {
      return "[]";
    }
  };
  const raw = useSyncExternalStore(
    (cb) => {
      window.addEventListener(`stops:${key}`, cb);
      window.addEventListener("storage", cb);
      return () => {
        window.removeEventListener(`stops:${key}`, cb);
        window.removeEventListener("storage", cb);
      };
    },
    read,
    () => "[]",
  );
  const stops = useMemo(() => {
    try {
      return (JSON.parse(raw) as Place[]).filter((p) => typeof p.lat === "number" && typeof p.lng === "number").slice(0, 8);
    } catch {
      return [];
    }
  }, [raw]);
  const save = (next: Place[]) => {
    try {
      window.localStorage.setItem(key, JSON.stringify(next));
    } catch {
      // storage unavailable: the plan just isn't remembered
    }
    window.dispatchEvent(new Event(`stops:${key}`));
  };
  return [stops, save];
}

/**
 * Trip planner: add places to visit, see them on a map, and estimate miles,
 * drive time and fuel or charging cost from the area's typical prices.
 * Everything here is an estimate; prices are editable.
 */
export function TripPlanner({
  storageKey,
  start,
  vehicle,
  days,
  rentalTotalCents,
  rates,
}: {
  storageKey: string;
  start: Place;
  vehicle: { make: string; model: string; vehicleType: string; transmission?: string; fuelType?: string };
  days: number;
  rentalTotalCents: number;
  rates: Rates;
}) {
  const [stops, setStops] = useStoredStops(`carrus.plan.${storageKey}`);
  const efficiency = efficiencyFor(vehicle);
  const isEv = efficiency.kind === "ev";
  const [charging, setCharging] = useState<"fast" | "home">("fast");
  const [price, setPrice] = useState<string>(String(isEv ? rates.fastKwh : rates.gas));
  const [localMilesPerDay, setLocalMilesPerDay] = useState("20");
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Place[]>([]);
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) return;
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await fetch(`/api/places?q=${encodeURIComponent(q)}`, { signal: ctrl.signal });
        const body = (await res.json()) as { data?: Place[] };
        setResults(body.data ?? []);
      } catch {
        // aborted or offline
      } finally {
        setSearching(false);
      }
    }, 300);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [query]);

  const unitPrice = Number(price) || 0;
  const extraMiles = Math.max(0, Number(localMilesPerDay) || 0) * days;
  const est = estimateTrip({ ...start, name: start.label }, stops.map((s) => ({ ...s, name: s.label })), efficiency, unitPrice, { extraMiles });
  const points = [{ ...start, kind: "pickup" as const }, ...stops.map((s) => ({ ...s, kind: "stop" as const }))];

  function add(place: Place) {
    if (stops.length >= 8) return;
    setStops([...stops, place]);
    setQuery("");
    setResults([]);
  }

  return (
    <div className="space-y-5" data-testid="trip-planner">
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <TripMap points={points} route className="h-72 sm:h-80" />
        <div className="min-w-0 space-y-3">
          <div className="relative">
            <label htmlFor={`plan-${storageKey}`} className="mb-1 block text-sm font-medium text-gray-800">Add a stop</label>
            <input
              id={`plan-${storageKey}`}
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                if (e.target.value.trim().length < 2) setResults([]);
              }}
              placeholder="Any US city, e.g. Monterey"
              autoComplete="off"
              className={inputCls}
              aria-describedby={`plan-help-${storageKey}`}
            />
            {(results.length > 0 || searching) && query.trim().length >= 2 && (
              <ul className="absolute z-20 mt-1 w-full overflow-hidden rounded-xl border hairline bg-white shadow-[var(--shadow-soft)]" role="listbox" aria-label="Matching places">
                {searching && results.length === 0 && <li className="px-3 py-2 text-sm text-gray-500">Searching…</li>}
                {results.map((r) => (
                  <li key={`${r.label}-${r.lat}`}>
                    <button type="button" role="option" aria-selected="false" onClick={() => add(r)} className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-gray-800 hover:bg-gray-50">
                      <Plus className="size-3.5 text-accent" aria-hidden /> {r.label}
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <p id={`plan-help-${storageKey}`} className="mt-1 text-xs text-gray-500">The route returns to pickup at the end. Saved on this device.</p>
          </div>
          <ol className="space-y-1.5 text-sm">
            <li className="flex items-center gap-2 text-gray-900">
              <span className="flex size-6 items-center justify-center rounded-full bg-[#111] shrink-0 text-[0.7rem] font-bold text-[#fafafa]">P</span>
              <span className="min-w-0 flex-1 truncate">{start.label}</span>
            </li>
            {stops.map((s, i) => (
              <li key={`${s.label}-${i}`} className="flex items-center gap-2 text-gray-800">
                <span className="flex size-6 items-center justify-center rounded-full bg-accent shrink-0 text-[0.7rem] font-bold text-accent-contrast">{i + 1}</span>
                <span className="min-w-0 flex-1 truncate">{s.label}</span>
                <button type="button" onClick={() => setStops(stops.filter((_, j) => j !== i))} className="rounded-full p-1.5 text-gray-500 hover:bg-gray-100 hover:text-red-700" aria-label={`Remove ${s.label}`}>
                  <Trash2 className="size-3.5" aria-hidden />
                </button>
              </li>
            ))}
            {stops.length === 0 && <li className="flex items-center gap-2 text-gray-500"><MapPin className="size-4" aria-hidden /> No stops yet</li>}
          </ol>
        </div>
      </div>

      <div className="grid gap-4 rounded-2xl bg-gray-50 p-4 sm:grid-cols-3">
        <label className="text-sm text-gray-700">
          {isEv ? "Charging price ($/kWh)" : "Gas price ($/gal)"}
          <input value={price} onChange={(e) => setPrice(e.target.value)} inputMode="decimal" className={`${inputCls} mt-1`} />
        </label>
        {isEv ? (
          <fieldset className="text-sm text-gray-700">
            <legend className="mb-1">Where you charge</legend>
            <div className="flex gap-2">
              {(["fast", "home"] as const).map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => {
                    setCharging(c);
                    setPrice(String(c === "fast" ? rates.fastKwh : rates.homeKwh));
                  }}
                  aria-pressed={charging === c}
                  className={`flex-1 rounded-full border px-3 py-2 ${charging === c ? "border-accent bg-accent text-accent-contrast" : "border-gray-300 text-gray-700"}`}
                >
                  {c === "fast" ? "Fast charger" : "Home / hotel"}
                </button>
              ))}
            </div>
          </fieldset>
        ) : (
          <div className="text-sm text-gray-700">
            Efficiency
            <p className="mt-2 font-medium text-gray-900">~{efficiency.mpg} mpg ({vehicle.vehicleType})</p>
          </div>
        )}
        <label className="text-sm text-gray-700">
          Local driving (mi/day)
          <input value={localMilesPerDay} onChange={(e) => setLocalMilesPerDay(e.target.value)} inputMode="numeric" className={`${inputCls} mt-1`} />
        </label>
      </div>

      <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border hairline bg-[var(--hairline)] sm:grid-cols-4" data-testid="trip-estimate">
        {[
          ["Distance", `${Math.round(est.miles).toLocaleString()} mi`],
          ["Drive time", `${est.hours < 1 ? `${Math.round(est.hours * 60)} min` : `${est.hours.toFixed(1)} h`}`],
          [isEv ? "Charging" : "Fuel", `${money(est.energyCostCents)} · ${est.energy.toFixed(1)} ${est.energyUnit}`],
          ["Trip total", money(rentalTotalCents + est.energyCostCents)],
        ].map(([k, v]) => (
          <div key={k} className="bg-white p-4">
            <dt className="flex items-center gap-1.5 text-xs text-gray-500">
              {k === "Fuel" && <Fuel className="size-3.5" aria-hidden />}
              {k === "Charging" && <Zap className="size-3.5" aria-hidden />}
              {k}
            </dt>
            <dd className={`mt-1 tabular-nums text-gray-900 ${k === "Trip total" ? "font-display text-xl font-semibold" : "font-semibold"}`}>{v}</dd>
          </div>
        ))}
      </dl>
      <p className="text-xs text-gray-500">
        Estimates: road distance is about 1.25 times the straight line, at an average of 50 mph.{" "}
        {isEv ? `~${efficiency.kwhPer100mi} kWh per 100 miles.` : ""} Default {isEv ? "charging" : "gas"} price is the typical {rates.metro} price ({rates.asOf}), not a live quote. Trip total = rental {money(rentalTotalCents)} + {isEv ? "charging" : "fuel"}.
      </p>
    </div>
  );
}
