import type { Metadata } from "next";
import { setSupportStatusAction } from "@/app/actions/admin";
import { ActionForm, AdminResult, FilterChips } from "@/components/admin-ui";
import { Badge, PageShell, cardCls, linkCls } from "@/components/ui";
import { requireRole } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { SUPPORT_TOPICS } from "@/lib/support";
import { formatDateTime } from "@/lib/time";

export const metadata: Metadata = { title: "Support requests" };

const TZ = "America/Los_Angeles";
const STATUSES = [
  { value: "open", label: "Open" },
  { value: "answered", label: "Answered" },
  { value: "closed", label: "Closed" },
  { value: "all", label: "All" },
];
const TOPIC: Record<string, string> = Object.fromEntries(SUPPORT_TOPICS.map((t) => [t.value, t.label]));
const NEXT: Record<string, { status: string; label: string; tone: "primary" | "secondary" }[]> = {
  open: [{ status: "answered", label: "Mark answered", tone: "primary" }, { status: "closed", label: "Close", tone: "secondary" }],
  answered: [{ status: "closed", label: "Close", tone: "primary" }, { status: "open", label: "Reopen", tone: "secondary" }],
  closed: [{ status: "open", label: "Reopen", tone: "secondary" }],
};

/** Messages from the "Need help?" chat on the home page. Replies go out by email. */
export default async function AdminSupportPage({ searchParams }: { searchParams: Promise<{ status?: string; result?: string; detail?: string }> }) {
  await requireRole("admin", "/admin/support");
  const { status = "open", result, detail } = await searchParams;
  const current = STATUSES.some((s) => s.value === status) ? status : "open";
  const db = await createClient();
  let query = db.from("support_requests").select("id, ticket_number, user_id, name, email, topic, message, status, created_at").order("created_at", { ascending: current === "open" }).limit(200);
  if (current !== "all") query = query.eq("status", current);
  const [{ data: rows }, { data: all }] = await Promise.all([query, db.from("support_requests").select("status")]);
  const tally = (s: string) => (all ?? []).filter((r) => s === "all" || r.status === s).length;
  const back = `/admin/support?status=${current}`;

  return (
    <PageShell wide title="Support requests" intro="Messages sent through the Need help? chat. Reply to the person by email, then mark the ticket answered so the team knows it is handled.">
      <div className="space-y-6">
        <AdminResult result={result} detail={detail} />
        <FilterChips base="/admin/support" param="status" current={current} options={STATUSES.map((s) => ({ ...s, count: tally(s.value) }))} />
        {rows?.length ? (
          <ul className="grid gap-3 xl:grid-cols-2 2xl:grid-cols-3">
            {rows.map((r) => (
              <li key={r.id} className={`${cardCls} flex flex-col p-5 text-sm text-gray-700`} data-testid="support-row" data-ticket={r.ticket_number}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-base font-semibold text-gray-900">Ticket #{r.ticket_number}</p>
                  <span className="flex gap-1.5">
                    <Badge tone="blue">{TOPIC[r.topic] ?? r.topic}</Badge>
                    <Badge tone={r.status === "open" ? "amber" : r.status === "answered" ? "green" : "neutral"}>{r.status === "open" ? "Open" : r.status === "answered" ? "Answered" : "Closed"}</Badge>
                  </span>
                </div>
                <p className="mt-1">
                  {r.name} · <a href={`mailto:${r.email}?subject=${encodeURIComponent(`Carrus support ticket #${r.ticket_number}`)}`} className={`${linkCls} break-all`}>{r.email}</a>
                  {r.user_id ? "" : " · guest"}
                </p>
                <p className="text-xs text-gray-600">{formatDateTime(r.created_at, TZ)}</p>
                <p className="mt-3 flex-1 whitespace-pre-wrap break-words rounded-lg bg-gray-50 p-3 leading-relaxed">{r.message}</p>
                <div className="mt-4 flex flex-wrap gap-2">
                  {(NEXT[r.status] ?? []).map((n) => (
                    <ActionForm key={n.status} action={setSupportStatusAction} hidden={{ requestId: r.id, status: n.status }} back={back} label={n.label} tone={n.tone} />
                  ))}
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className={`${cardCls} p-4 text-sm text-gray-700`}>{current === "open" ? "No open support requests." : "Nothing here."}</p>
        )}
      </div>
    </PageShell>
  );
}
