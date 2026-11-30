"use client";

import dynamic from "next/dynamic";
import type { MapPoint } from "@/components/trip-map";

const TripMap = dynamic(() => import("@/components/trip-map").then((m) => m.TripMap), {
  ssr: false,
  loading: () => <div className="h-64 w-full animate-pulse rounded-2xl bg-gray-100" />,
});

/** Map of pickup locations (Trips page, trip details), optionally with a driving route. */
export function TripsMap({ points, path, className = "h-64 sm:h-72" }: { points: MapPoint[]; path?: [number, number][]; className?: string }) {
  return <TripMap points={points} path={path} className={className} />;
}
