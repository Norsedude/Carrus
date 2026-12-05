import Link from "next/link";
import { AlertCircle, ArrowUpRight, CheckCircle2 } from "lucide-react";
import { StateBadge } from "@/components/ui";
import { openTaskCount } from "@/lib/pickup-tasks";
import type { HostTask, Inbox } from "@/server/inbox";
import type { listConversations } from "@/server/messages/service";
import type { VehicleSnapshot } from "@/server/booking/service";

export function InboxDashboard({ inbox, result, extraTasks = [] }: { inbox: Inbox; result: Awaited<ReturnType<typeof listConversations>>; extraTasks?: HostTask[] }) {
  const count = inbox.groups.reduce((sum, g) => sum + openTaskCount(g.tasks), 0) + inbox.hostTasks.length + (inbox.profileMissing.length ? 1 : 0) + extraTasks.length;
  const actions = [
    ...(inbox.profileMissing.length ? [{ key: "documents", title: "Add your driver documents", detail: "Required for your trips", href: "/account#documents" }] : []),
    ...inbox.hostTasks.map((t) => ({ key: t.bookingId, title: t.title, detail: t.detail, href: `/inbox/${t.bookingId}` })),
    ...inbox.groups.flatMap((g) => { const next = g.tasks.find((t) => !t.done && t.available); return next ? [{ key: g.bookingId, title: next.title, detail: `${g.vehicle} · ${g.reference}`, href: g.href }] : []; }),
    ...extraTasks.map((t) => ({ key: t.bookingId, title: t.title, detail: t.detail, href: t.href })),
  ];
  return <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 sm:p-6" data-testid="inbox-dashboard">
    <h2 className="text-xl font-semibold text-gray-900">Your inbox at a glance</h2>
    <div className="mt-4 grid grid-cols-3 gap-2">
      {[ ["Conversations", `${result.conversations.length}${result.hasMore ? "+" : ""}`], ["Steps to do", count], ["Unread updates", inbox.unread] ].map(([label, value]) => <div key={label} className="rounded-xl border border-gray-200 p-3"><p className="text-xl font-semibold text-gray-900">{value}</p><p className="mt-1 text-[11px] text-gray-500">{label}</p></div>)}
    </div>
    <section className="mt-6" aria-labelledby="dashboard-actions-heading">
      <h3 id="dashboard-actions-heading" className="flex items-center gap-2 text-sm font-semibold text-gray-900"><AlertCircle className="size-4 text-amber-700" aria-hidden />Action needed</h3>
      {actions.length ? <ul className="mt-3 space-y-2">{actions.slice(0, 3).map((a) => <li key={a.key}><Link href={a.href} className="flex items-center gap-3 rounded-xl border border-amber-200 border-l-4 bg-amber-50/60 p-3" data-testid="dashboard-action"><div className="min-w-0 flex-1"><p className="text-sm font-semibold text-gray-900">{a.title}</p><p className="mt-1 truncate text-xs text-gray-600">{a.detail}</p></div><ArrowUpRight className="size-4 shrink-0" aria-hidden /></Link></li>)}</ul> : <p className="mt-3 flex items-center gap-2 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800"><CheckCircle2 className="size-4" aria-hidden />You are all caught up.</p>}
    </section>
    <section className="mt-6" aria-labelledby="dashboard-bookings-heading">
      <h3 id="dashboard-bookings-heading" className="text-sm font-semibold text-gray-900">Recent bookings</h3>
      <ul className="mt-3 divide-y divide-gray-100">{result.conversations.slice(0, 3).map((c) => { const v = c.vehicle_snapshot as unknown as VehicleSnapshot; return <li key={c.id}><Link href={`/inbox/${c.id}`} className="flex flex-wrap items-center justify-between gap-2 py-3"><div><p className="text-sm font-medium text-gray-900">{v.make} {v.model}</p><p className="mt-1 text-xs text-gray-500">{c.reference} · {c.person.name}</p></div><StateBadge state={c.state!} /></Link></li>; })}</ul>
      {!result.conversations.length && <p className="mt-3 text-sm text-gray-500">Your bookings will appear here.</p>}
    </section>
  </div>;
}
