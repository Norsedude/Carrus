import type { NextRequest } from "next/server";
import { getSessionUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { PERIODS, buildReport, ledgerCsv, type Period } from "@/server/admin/reports";

// GET /admin/reports/export?period=30 -> the reservation ledger as CSV, for administrators only.
export async function GET(request: NextRequest) {
  const user = await getSessionUser();
  if (!user?.roles.includes("admin")) return new Response("Administrator access required", { status: 403 });
  const raw = request.nextUrl.searchParams.get("period") ?? "30";
  const period = (PERIODS.some((p) => p.value === raw) ? raw : "30") as Period;
  // Runs as the admin's own session, so row-level security still applies.
  const report = await buildReport(await createClient(), period);
  const stamp = new Date().toISOString().slice(0, 10);
  return new Response(ledgerCsv(report.ledger), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="carrus-transactions-${period === "all" ? "all-time" : `${period}d`}-${stamp}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
