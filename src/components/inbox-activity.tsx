import Link from "next/link";
import { ArrowRight, Bell, CheckCircle2, Circle, ClipboardList, IdCard, KeyRound } from "lucide-react";
import { markNotificationsReadAction } from "@/app/actions/account";
import { markGuestInboxReadAction } from "@/app/actions/pickup-prep";
import { markBookingUpdatesReadAction } from "@/app/actions/messages";
import { btnPrimary, btnSecondary, cardCls } from "@/components/ui";
import { DOCUMENT_LABELS, openTaskCount } from "@/lib/pickup-tasks";
import { formatDateTime } from "@/lib/time";
import type { HostTask, Inbox } from "@/server/inbox";

export function InboxTasks({ inbox, extraTasks = [] }: { inbox: Inbox; extraTasks?: HostTask[] }) {
  const todo = inbox.groups.reduce((sum, g) => sum + openTaskCount(g.tasks), 0) + inbox.hostTasks.length + (inbox.profileMissing.length ? 1 : 0) + extraTasks.length;
  return <div className="flex min-h-0 flex-1 flex-col">
    <h2 id="todo-heading" className="flex shrink-0 items-center gap-2 border-b border-gray-100 px-4 py-3 text-base font-semibold"><ClipboardList className="size-4 text-accent" aria-hidden /> Tasks {todo > 0 && <span className="ml-auto text-xs font-normal text-gray-500">{todo} to do</span>}</h2>
    <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-3">
{(inbox.groups.length > 0 || inbox.hostTasks.length > 0 || inbox.profileMissing.length > 0) && (
          <section aria-labelledby="todo-heading" data-testid="inbox-tasks">

            <div className="space-y-3">
              {inbox.profileMissing.length > 0 && (
                <article className={`${cardCls} flex flex-col border-red-200 p-3`} data-testid="profile-task">
                  <p className="flex items-center gap-2 text-xs font-medium uppercase tracking-[0.14em] text-red-700"><IdCard className="size-3.5" aria-hidden /> Required</p>
                  <h3 className="mt-1 text-sm font-semibold text-gray-900">Add your driver documents</h3>
                  <p className="text-sm text-gray-600">
                    Upload your {inbox.profileMissing.map((k) => DOCUMENT_LABELS[k].toLowerCase()).join(" and ")} to your profile.
                  </p>
                  <Link href="/account#documents" className={`${btnPrimary} mt-4 self-start text-sm`}>Upload documents <ArrowRight className="size-4" aria-hidden /></Link>
                </article>
              )}
              {inbox.groups.map((g) => {
                const left = openTaskCount(g.tasks);
                return (
                  <article key={g.bookingId} className={`${cardCls} flex flex-col p-3`} data-testid="task-group" data-reference={g.reference}>
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <h3 className="text-sm font-semibold text-gray-900">{g.vehicle}</h3>
                      <span className={`text-xs font-medium ${left ? "text-accent" : "text-emerald-700"}`}>{left ? `${left} left` : "All done"}</span>
                    </div>
                    <p className="text-sm text-gray-600">{g.reference} · pickup {g.pickup}</p>
                    <ul className="mt-3 space-y-2 text-sm">
                      {g.tasks.map((t) => (
                        <li key={t.key} className="flex items-start gap-2" data-testid="inbox-task" data-task={t.key} data-done={t.done ? "true" : "false"}>
                          {t.done ? <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-600" aria-hidden /> : <Circle className="mt-0.5 size-4 shrink-0 text-gray-300" aria-hidden />}
                          <span className={t.done ? "text-gray-500 line-through decoration-gray-300" : t.available ? "text-gray-900" : "text-gray-500"}>
                            {t.title}
                            {!t.done && !t.available && <span className="block text-xs no-underline">{t.detail}</span>}
                          </span>
                        </li>
                      ))}
                    </ul>
                    <Link href={g.href} className={`${left ? btnPrimary : btnSecondary} mt-4 self-start text-sm`}>
                      {left ? "Finish these steps" : "Open reservation"} <ArrowRight className="size-4" aria-hidden />
                    </Link>
                  </article>
                );
              })}
              {inbox.hostTasks.map((t) => (
                <article key={t.bookingId} className={`${cardCls} flex flex-col p-3`} data-testid="host-task">
                  <p className="flex items-center gap-2 text-xs font-medium uppercase tracking-[0.14em] text-gray-500"><KeyRound className="size-3.5" aria-hidden /> Your listing</p>
                  <h3 className="mt-1 text-sm font-semibold text-gray-900">{t.title}</h3>
                  <p className="text-sm text-gray-600">{t.detail}</p>
                  <Link href={t.href} className={`${btnPrimary} mt-4 self-start text-sm`}>Open reservation <ArrowRight className="size-4" aria-hidden /></Link>
                </article>
              ))}
            </div>
          </section>
        )}
      {extraTasks.map((task) => <article key={task.bookingId} className="mt-3 rounded-xl border border-amber-200 border-l-4 bg-amber-50/60 p-3"><p className="text-xs font-semibold text-amber-800">DO NEXT</p><h3 className="mt-1 text-sm font-semibold text-gray-900">{task.title}</h3><p className="mt-1 text-xs text-gray-600">{task.detail}</p><Link href={task.href} className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-gray-900 underline underline-offset-4">Open booking <ArrowRight className="size-3" aria-hidden /></Link></article>)}
      {todo === 0 && inbox.groups.length === 0 && <p className="text-sm text-gray-500">You are all caught up.</p>}
    </div>
  </div>;
}

export function InboxUpdates({ inbox, bookingId }: { inbox: Inbox; bookingId?: string }) {
  return <section aria-labelledby="messages-heading" className="flex min-h-0 flex-1 flex-col">
          <div className="shrink-0 border-b border-gray-100 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <h2 id="messages-heading" className="flex items-center gap-2 text-base"><Bell className="size-5 text-accent" aria-hidden /> Updates</h2>
            {inbox.unread > 0 && (
              <form action={bookingId ? markBookingUpdatesReadAction.bind(null, bookingId) : inbox.mode === "guest" ? markGuestInboxReadAction : markNotificationsReadAction}>
                <button type="submit" className="text-xs font-medium text-gray-600 underline-offset-4 hover:underline">Mark all as read</button>
              </form>
            )}
          </div>
<div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-3">
          {inbox.notifications.length === 0 ? (
            <p className="text-xs text-gray-600">Booking updates and host replies will show up here.</p>
          ) : (
            <ul className="space-y-2" data-testid="inbox">
              {inbox.notifications.map((n) => (
                <li key={n.id} className={`${cardCls} flex gap-3 p-3 ${n.read_at ? "" : "border-accent/40 bg-accent-soft/40"}`} data-testid="notification" data-kind={n.kind}>
                  <span aria-hidden className={`mt-2 size-2 shrink-0 rounded-full ${n.read_at ? "bg-transparent" : "bg-accent"}`} />
                  <div className="min-w-0 flex-1">
                    <p className="line-clamp-2 text-xs font-semibold text-gray-900">
                      {n.link ? <Link href={n.link} className="underline-offset-4 hover:underline">{n.title}</Link> : n.title}
                      {!n.read_at && <span className="sr-only"> (unread)</span>}
                    </p>
                    {n.body && <p className="mt-0.5 line-clamp-2 text-xs text-gray-600">{n.body}</p>}
                    <p className="mt-1 text-xs text-gray-500">{formatDateTime(n.created_at, "America/Los_Angeles")}</p>
                  </div>
                </li>
              ))}
            </ul>
          )}

    </div>
  </section>;
}
