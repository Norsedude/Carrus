import type { Metadata } from "next";
import Link from "next/link";
import { AdminTable, FilterChips, tdCls } from "@/components/admin-ui";
import { PageShell, btnSecondary } from "@/components/ui";
import { requireRole } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { formatDateTime } from "@/lib/time";

export const metadata: Metadata = { title: "Audit log" };

const TZ = "America/Los_Angeles";
const PAGE = 50;
const TYPES = [
  { value: "", label: "Everything" },
  { value: "partner", label: "Partners" },
  { value: "vehicle", label: "Listings" },
  { value: "booking", label: "Reservations" },
  { value: "dispute", label: "Disputes" },
  { value: "account", label: "Accounts" },
  { value: "support_request", label: "Support" },
];

/** Every recorded privileged change: who did what, to what, when and why. */
export default async function AdminAuditPage({ searchParams }: { searchParams: Promise<{ type?: string; page?: string }> }) {
  await requireRole("admin", "/admin/audit");
  const { type = "", page: rawPage = "1" } = await searchParams;
  const filter = TYPES.some((t) => t.value === type) ? type : "";
  const page = Math.max(1, Math.min(1000, Number.parseInt(rawPage, 10) || 1));
  const db = await createClient();
  let query = db.from("audit_events").select("id, actor_id, action, target_type, target_id, reason, created_at", { count: "exact" }).order("id", { ascending: false }).range((page - 1) * PAGE, page * PAGE - 1);
  if (filter) query = query.eq("target_type", filter);
  const { data: rows, count } = await query;
  const actorIds = [...new Set((rows ?? []).map((r) => r.actor_id).filter((x): x is string => !!x))];
  const { data: people } = actorIds.length ? await db.from("profiles").select("id, display_name").in("id", actorIds) : { data: [] };
  const names = new Map((people ?? []).map((p) => [p.id, p.display_name]));
  const pages = Math.max(1, Math.ceil((count ?? 0) / PAGE));
  const href = (p: number) => `/admin/audit?${new URLSearchParams({ ...(filter ? { type: filter } : {}), page: String(p) })}`;

  return (
    <PageShell wide title="Audit log" intro="Each approval, suspension, decision, cancellation, status change and deletion, newest first. Entries cannot be edited or deleted from Carrus.">
      <div className="space-y-6">
        <FilterChips base="/admin/audit" param="type" current={filter} options={TYPES} />
        <AdminTable head={["When", "Who", "Action", "On", "Details"]} empty={(rows ?? []).length === 0 && "No events recorded."}>
          {(rows ?? []).map((a) => (
            <tr key={a.id}>
              <td className={`${tdCls} whitespace-nowrap`}>{formatDateTime(a.created_at, TZ)}</td>
              <td className={tdCls}>{a.actor_id ? names.get(a.actor_id) || "Unnamed account" : "System"}</td>
              <td className={`${tdCls} font-medium text-gray-900`}>{a.action}</td>
              <td className={tdCls}>
                {a.target_type === "dispute" ? (
                  <Link href={`/admin/disputes/${a.target_id}`} className="underline underline-offset-2">dispute</Link>
                ) : a.target_type === "booking" ? (
                  <Link href={`/admin/reservations/${a.target_id}`} className="underline underline-offset-2">reservation</Link>
                ) : (
                  a.target_type.replace("_", " ")
                )}
              </td>
              <td className={`${tdCls} max-w-xl break-words`}>{a.reason ?? ""}</td>
            </tr>
          ))}
        </AdminTable>
        {pages > 1 && (
          <nav aria-label="Pages" className="flex items-center justify-between gap-3 text-sm text-gray-700">
            {page > 1 ? <Link href={href(page - 1)} className={btnSecondary}>Newer</Link> : <span />}
            <span>Page {page} of {pages}</span>
            {page < pages ? <Link href={href(page + 1)} className={btnSecondary}>Older</Link> : <span />}
          </nav>
        )}
      </div>
    </PageShell>
  );
}
