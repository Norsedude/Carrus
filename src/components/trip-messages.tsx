import Link from "next/link";
import { Bell } from "lucide-react";
import { cardCls } from "@/components/ui";
import { formatDateTime } from "@/lib/time";
import type { InboxNotification } from "@/server/inbox";

/** The inbox messages about one trip: confirmation, reminders, host updates. */
export function TripMessages({ messages, timeZone }: { messages: InboxNotification[]; timeZone: string }) {
  return (
    <section className={`${cardCls} p-5`} aria-labelledby="trip-messages-heading" data-testid="trip-messages">
      <div className="flex items-center justify-between gap-2">
        <h2 id="trip-messages-heading" className="flex items-center gap-2 text-lg font-semibold text-gray-900"><Bell className="size-4 text-accent" aria-hidden /> Messages about this trip</h2>
        <Link href="/inbox" className="text-sm font-medium text-gray-700 underline-offset-4 hover:underline">Inbox</Link>
      </div>
      {messages.length === 0 ? (
        <p className="mt-3 text-sm text-gray-600">Updates from Carrus and your host will show up here.</p>
      ) : (
        <ul className="mt-3 space-y-3">
          {messages.map((n) => (
            <li key={n.id} className="flex gap-3 text-sm" data-testid="trip-message" data-kind={n.kind}>
              <span aria-hidden className={`mt-1.5 size-2 shrink-0 rounded-full ${n.read_at ? "bg-gray-300" : "bg-accent"}`} />
              <div className="min-w-0">
                <p className="font-medium text-gray-900">{n.title}</p>
                {n.body && <p className="text-gray-600">{n.body}</p>}
                <p className="mt-0.5 text-xs text-gray-500">{formatDateTime(n.created_at, timeZone)}</p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
