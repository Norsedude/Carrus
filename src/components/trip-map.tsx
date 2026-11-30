"use client";

import "leaflet/dist/leaflet.css";
import { useEffect, useRef } from "react";
import type { Map as LeafletMap } from "leaflet";

export type MapPoint = { lat: number; lng: number; label: string; kind?: "pickup" | "stop" | "origin" };

/**
 * OpenStreetMap map (Leaflet). Draws the points, a dashed line through them
 * when `route` is set, and a solid road line when `path` is given (driving
 * directions). Loaded only in the browser; tiles come from OpenStreetMap under
 * its usage policy, with the required attribution.
 */
export function TripMap({
  points,
  route = false,
  path,
  className = "h-72",
}: {
  points: MapPoint[];
  route?: boolean;
  path?: [number, number][];
  className?: string;
}) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<LeafletMap | null>(null);
  const key = JSON.stringify([points, route, path]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const L = (await import("leaflet")).default;
      if (cancelled || !el.current) return;
      if (!map.current) {
        map.current = L.map(el.current, { scrollWheelZoom: false, attributionControl: true });
        L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
          maxZoom: 18,
          attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
        }).addTo(map.current);
      }
      const m = map.current;
      m.eachLayer((layer) => {
        if (!(layer instanceof L.TileLayer)) m.removeLayer(layer);
      });
      const accent = getComputedStyle(document.documentElement).getPropertyValue("--c-accent").trim() || "#3550c8";
      const latlngs = points.map((p) => L.latLng(p.lat, p.lng));
      const road = (path ?? []).map(([lat, lng]) => L.latLng(lat, lng));
      if (road.length > 1) {
        L.polyline(road, { color: "#ffffff", weight: 8, opacity: 0.9 }).addTo(m);
        L.polyline(road, { color: accent, weight: 5, opacity: 1 }).addTo(m);
      }
      points.forEach((p, i) => {
        L.circleMarker(latlngs[i], {
          radius: p.kind === "pickup" ? 9 : 7,
          color: "#ffffff",
          weight: p.kind === "origin" ? 3 : 2,
          fillColor: p.kind === "pickup" ? "#111111" : p.kind === "origin" ? "#2a7de1" : accent,
          fillOpacity: 1,
        })
          .bindTooltip(p.label, { direction: "top", offset: [0, -8], permanent: road.length > 1 && p.kind === "pickup" })
          .addTo(m);
      });
      if (route && latlngs.length > 1) {
        const loop = points[0]?.kind === "pickup" ? [...latlngs, latlngs[0]] : latlngs;
        L.polyline(loop, { color: accent, weight: 3, dashArray: "6 8", opacity: 0.9 }).addTo(m);
      }
      const all = [...latlngs, ...road];
      if (all.length === 1) m.setView(all[0], 12);
      else if (all.length > 1) m.fitBounds(L.latLngBounds(all), { padding: [30, 30], maxZoom: road.length > 1 ? 15 : 13 });
      else m.setView([39.8, -98.6], 3);
    })();
    return () => {
      cancelled = true;
    };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(
    () => () => {
      map.current?.remove();
      map.current = null;
    },
    [],
  );

  return <div ref={el} className={`trip-map z-0 w-full overflow-hidden rounded-2xl border hairline bg-gray-100 ${className}`} role="img" aria-label={`Map: ${points.map((p) => p.label).join(", ")}`} />;
}
