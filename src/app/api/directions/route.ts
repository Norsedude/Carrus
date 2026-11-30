import type { NextRequest } from "next/server";
import { fail, ok } from "@/lib/api";
import { allowRequest, RATE_LIMITED_MESSAGE } from "@/lib/rate-limit";
import { drivingRoute } from "@/server/directions";

// GET /api/directions?from=lat,lng&to=lat,lng -> driving route { miles, minutes, path, steps, approximate }.
// Used by the pickup map on trip pages. Nothing is logged or stored.

function point(raw: string | null): { lat: number; lng: number } | null {
  const m = /^(-?\d{1,2}(?:\.\d+)?),(-?\d{1,3}(?:\.\d+)?)$/.exec((raw ?? "").trim());
  if (!m) return null;
  const lat = Number(m[1]);
  const lng = Number(m[2]);
  return Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat, lng } : null;
}

export async function GET(request: NextRequest) {
  if (!(await allowRequest("api"))) return fail(429, { code: "rate_limited", message: RATE_LIMITED_MESSAGE });
  const from = point(request.nextUrl.searchParams.get("from"));
  const to = point(request.nextUrl.searchParams.get("to"));
  if (!from || !to) return fail(400, { code: "invalid_points", message: "Give from and to as lat,lng." });
  return ok(await drivingRoute(from, to));
}
