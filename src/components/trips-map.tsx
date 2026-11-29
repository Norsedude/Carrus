"use client";

import dynamic from "next/dynamic";
import type { MapPoint } from "@/components/trip-map";

const TripMap = dynamic(() => import("@/components/trip-map").then((m) => m.TripMap), {
  ssr: false,
  loading: () => <div className="h-64 w-full animate-pulse rounded-2xl bg-gray-100" />,
});

/** Map of upcoming pickup locations on the Trips page. */
export function TripsMap({ points }: { points: MapPoint[] }) {
  return <TripMap points={points} className="h-64 sm:h-72" />;
}
