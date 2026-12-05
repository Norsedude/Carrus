import Link from "next/link";
import { btnSecondary, cardCls } from "@/components/ui";
import { Avatar } from "@/components/avatar";
import { formatDateTime } from "@/lib/time";
import type { VehicleSnapshot } from "@/server/booking/service";
import type { listConversations } from "@/server/messages/service";

export function Conversations({ result, page, view, activeId }: {
  result: Awaited<ReturnType<typeof listConversations>>;
  activeId?: string;
  page: number;
  view: "all" | "active" | "history";
}) {
  const baseHref = activeId ? `/inbox/${activeId}` : "/inbox";
  return (
    <section id="conversations" className="flex min-h-0 flex-1 flex-col p-3" aria-labelledby="conversations-heading" data-testid="conversations">
      <h2 id="conversations-heading" className="sr-only">Conversations</h2>
      <nav aria-label="Conversation filters" className="mb-2 flex shrink-0 gap-5 border-b border-gray-200">
        {(["all", "active", "history"] as const).map((filter) => (
          <Link key={filter} href={`${baseHref}?view=${filter}`} scroll={false} aria-label={filter === "all" ? "All conversations" : filter === "active" ? "Current trips" : "Past trips"} aria-current={filter === view ? "page" : undefined}
            className={`border-b-2 pb-3 text-sm transition-colors ${filter === view ? "border-gray-900 font-semibold text-gray-900" : "border-transparent text-gray-500 hover:text-gray-900"}`}>{filter === "all" ? "All" : filter === "active" ? "Current" : "Past"}</Link>
        ))}
      </nav>
      {result.conversations.length === 0 ? (
        <div className={`${cardCls} p-6 text-sm text-gray-600`}>
          {view === "history" ? "No past conversations." : "No conversations yet. Book a car to get started."}
        </div>
      ) : (
        <ul className="min-h-0 flex-1 divide-y divide-gray-100 overflow-y-auto overscroll-contain">
          {result.conversations.map((c) => {
            const v = c.vehicle_snapshot as unknown as VehicleSnapshot;
            return (
              <li key={c.id}>
                <Link href={`/inbox/${c.id}${view === "all" && page === 1 ? "" : `?view=${view}&page=${page}`}`} scroll={false} aria-current={c.id === activeId ? "page" : undefined} className={`flex items-center gap-3 rounded-xl px-2 py-3 transition-colors hover:bg-gray-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent ${c.id === activeId ? "bg-gray-100" : ""}`} data-testid="conversation" data-reference={c.reference}>
                  <span data-testid="conversation-avatar"><Avatar url={c.person.avatarUrl} name={c.person.name} className="size-9 text-xs" /></span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="truncate text-sm font-semibold text-gray-900" data-testid="conversation-name">{c.person.name}</span>
                      <time dateTime={c.updated_at!} title={formatDateTime(c.updated_at!, v.timeZone)} className="shrink-0 text-[10px] text-gray-500">{new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: v.timeZone }).format(new Date(c.updated_at!))}</time>
                    </div>
                    <p className="mt-0.5 truncate text-xs text-gray-500">{v.make} {v.model} · {c.reference}</p>
                    <div className="mt-1 flex items-center gap-3">
                      <p className={`min-w-0 flex-1 truncate text-sm ${c.unread ? "text-gray-900" : "text-gray-500"}`}>{c.last_message_body ? `${c.last_sender_role === c.viewer ? "You: " : ""}${c.last_message_body}` : "No messages yet"}</p>
                      {!!c.unread && <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-gray-900 text-[11px] font-semibold text-white" data-testid="conversation-unread">{c.unread}<span className="sr-only"> unread</span></span>}
                    </div>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      {(page > 1 || result.hasMore) && (
        <nav aria-label="Conversation pages" className="mt-2 flex shrink-0 flex-wrap items-center gap-2">
          {page > 1 && <Link href={`${baseHref}?view=${view}&page=${page - 1}`} scroll={false} className={`${btnSecondary} px-2 py-1 text-xs`}>Previous conversations</Link>}
          <span className="text-sm text-gray-600">Page {page}</span>
          {result.hasMore && <Link href={`${baseHref}?view=${view}&page=${page + 1}`} scroll={false} className={`${btnSecondary} px-2 py-1 text-xs`}>More conversations</Link>}
        </nav>
      )}
    </section>
  );
}
