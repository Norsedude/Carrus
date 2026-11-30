"use client";

import { useCallback, useEffect, useState } from "react";
import { Clock, ExternalLink, LocateFixed, Navigation, Search, X } from "lucide-react";
import { TripsMap } from "@/components/trips-map";
import { btnPrimary, btnSecondary, inputCls } from "@/components/ui";

type Point = { lat: number; lng: number; label: string };
type Route = { miles: number; minutes: number; path: [number, number][]; steps: { instruction: string; miles: number }[]; approximate: boolean };

const BUFFER_MINUTES = 10;

function leaveBy(pickupAt: string, minutes: number, timeZone: string): string {
  const at = new Date(new Date(pickupAt).getTime() - (minutes + BUFFER_MINUTES) * 60_000);
  return at.toLocaleString("en-US", { timeZone, weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

const duration = (minutes: number) => (minutes >= 60 ? `${Math.floor(minutes / 60)} h ${minutes % 60} min` : `${minutes} min`);

/**
 * The pickup map with in-page driving directions: one click routes from the
 * renter's current location (or an address they type) to the pickup spot,
 * draws it on the map, and lists the turns. Opening the page at #directions
 * starts the location request right away.
 */
export function PickupDirections({ destination, pickupAt, timeZone, className = "" }: { destination: Point; pickupAt: string; timeZone: string; className?: string }) {
  const [origin, setOrigin] = useState<Point | null>(null);
  const [route, setRoute] = useState<Route | null>(null);
  const [status, setStatus] = useState<"idle" | "locating" | "routing" | "error">("idle");
  const [message, setMessage] = useState("");
  const [address, setAddress] = useState("");

  const routeFrom = useCallback(
    async (from: Point) => {
      setOrigin(from);
      setStatus("routing");
      setMessage("");
      try {
        const res = await fetch(`/api/directions?from=${from.lat},${from.lng}&to=${destination.lat},${destination.lng}`);
        const body = (await res.json()) as { data?: Route; error?: { message: string } };
        if (!res.ok || !body.data) throw new Error(body.error?.message ?? "No route");
        setRoute(body.data);
        setStatus("idle");
      } catch {
        setRoute(null);
        setStatus("error");
        setMessage("We could not get directions right now. Try again, or open them in Google Maps.");
      }
    },
    [destination.lat, destination.lng],
  );

  const fromMyLocation = useCallback(() => {
    if (!("geolocation" in navigator)) {
      setStatus("error");
      setMessage("This browser cannot share your location. Type a starting address instead.");
      return;
    }
    setStatus("locating");
    setMessage("");
    navigator.geolocation.getCurrentPosition(
      (pos) => routeFrom({ lat: Number(pos.coords.latitude.toFixed(5)), lng: Number(pos.coords.longitude.toFixed(5)), label: "Your location" }),
      (err) => {
        setStatus("error");
        setMessage(err.code === err.PERMISSION_DENIED ? "Location access is off. Allow it in your browser, or type a starting address." : "We could not find your location. Type a starting address instead.");
      },
      { enableHighAccuracy: false, timeout: 10_000, maximumAge: 120_000 },
    );
  }, [routeFrom]);

  async function fromAddress(e: React.FormEvent) {
    e.preventDefault();
    const q = address.trim();
    if (q.length < 2) return;
    setStatus("routing");
    setMessage("");
    try {
      const res = await fetch(`/api/places?q=${encodeURIComponent(q)}`);
      const body = (await res.json()) as { data?: { label: string; lat: number; lng: number }[] };
      const place = body.data?.[0];
      if (!place) {
        setStatus("error");
        setMessage(`We could not find "${q}". Try a city, airport or landmark.`);
        return;
      }
      await routeFrom({ lat: place.lat, lng: place.lng, label: place.label });
    } catch {
      setStatus("error");
      setMessage("We could not look up that place right now.");
    }
  }

  // Arriving from a trip card's "Directions" button: start right away.
  useEffect(() => {
    if (window.location.hash !== "#directions") return;
    const t = window.setTimeout(fromMyLocation, 0);
    return () => window.clearTimeout(t);
  }, [fromMyLocation]);

  const busy = status === "locating" || status === "routing";
  const google = `https://www.google.com/maps/dir/?api=1${origin ? `&origin=${origin.lat},${origin.lng}` : ""}&destination=${destination.lat},${destination.lng}&travelmode=driving`;
  const points = [
    ...(origin ? [{ ...origin, kind: "origin" as const }] : []),
    { ...destination, label: `Pickup: ${destination.label}`, kind: "pickup" as const },
  ];

  return (
    <div id="directions" className={`scroll-mt-28 space-y-3 ${className}`} data-testid="directions">
      <TripsMap points={points} path={route?.path} className="h-72 sm:h-80" />
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={fromMyLocation} disabled={busy} className={`${btnPrimary} text-sm`}>
          {status === "locating" ? <LocateFixed className="size-4 animate-pulse" aria-hidden /> : <Navigation className="size-4" aria-hidden />}
          {status === "locating" ? "Finding you…" : status === "routing" ? "Getting directions…" : "Directions from my location"}
        </button>
        <a href={google} target="_blank" rel="noopener noreferrer" className={`${btnSecondary} text-sm`}>
          Google Maps <ExternalLink className="size-3.5" aria-hidden />
        </a>
        {route && (
          <button type="button" onClick={() => { setRoute(null); setOrigin(null); }} className="inline-flex items-center gap-1 rounded-full px-3 py-2 text-sm text-gray-600 hover:text-gray-900">
            <X className="size-4" aria-hidden /> Clear
          </button>
        )}
      </div>
      <form onSubmit={fromAddress} className="flex gap-2" role="search" aria-label="Directions from an address">
        <label htmlFor="directions-from" className="sr-only">Start from an address</label>
        <input id="directions-from" value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Or start from a city, airport or address" className={`${inputCls} flex-1 text-sm`} />
        <button type="submit" disabled={busy} className={`${btnSecondary} text-sm`} aria-label="Get directions from this place"><Search className="size-4" aria-hidden /></button>
      </form>
      {message && <p role="status" className="text-sm font-medium text-red-700">{message}</p>}
      {route && origin && (
        <div className="rounded-2xl bg-gray-50 p-4" data-testid="route-summary">
          <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <span className="font-display text-2xl font-semibold text-gray-900">{duration(route.minutes)}</span>
            <span className="text-sm text-gray-700">{route.miles} mi from {origin.label}{route.approximate ? " (estimate)" : ""}</span>
          </p>
          <p className="mt-1 flex items-center gap-1.5 text-sm text-gray-700">
            <Clock className="size-4 text-accent" aria-hidden /> Leave by {leaveBy(pickupAt, route.minutes, timeZone)} to arrive {BUFFER_MINUTES} minutes early.
          </p>
          {route.steps.length > 0 && (
            <details className="mt-3">
              <summary className="cursor-pointer text-sm font-medium text-gray-900">Turn-by-turn ({route.steps.length} steps)</summary>
              <ol className="mt-2 max-h-64 space-y-1.5 overflow-y-auto pr-1 text-sm text-gray-700" data-testid="route-steps">
                {route.steps.map((s, i) => (
                  <li key={i} className="flex justify-between gap-3 border-b hairline pb-1.5 last:border-0">
                    <span>{s.instruction}</span>
                    {s.miles > 0 && <span className="shrink-0 tabular-nums text-gray-500">{s.miles} mi</span>}
                  </li>
                ))}
              </ol>
            </details>
          )}
          {route.approximate && <p className="mt-2 text-xs text-gray-500">Road directions are unavailable right now, so this is a straight-line estimate. Use Google Maps for turn-by-turn.</p>}
        </div>
      )}
    </div>
  );
}
