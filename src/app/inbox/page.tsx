import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Bell, CheckCircle2, Circle, ClipboardList, IdCard, KeyRound } from "lucide-react";
import { markNotificationsReadAction } from "@/app/actions/account";
import { markGuestInboxReadAction } from "@/app/actions/pickup-prep";
import { PageShell, btnPrimary, btnSecondary, cardCls } from "@/components/ui";
import { DOCUMENT_LABELS, openTaskCount } from "@/lib/pickup-tasks";
import { formatDateTime } from "@/lib/time";
import { expirePendingRequests } from "@/server/booking/requests";
import { loadInbox } from "@/server/inbox";

export const metadata: Metadata = { title: "Inbox" };

/**
 * One inbox for everyone: signed-in customers and partners, and guests (the
 * bookings made in this browser). It lists what still needs doing (sign,
 * upload, take photos, respond) and the messages Carrus sent.
 */
export default async function InboxPage() {
  await expirePendingRequests();
  const inbox = await loadInbox();

  if (inbox.mode === "none") {
    return (
      <PageShell title="Inbox">
        <div className={`${cardCls} flex flex-col items-center p-10 text-center`} data-testid="inbox-empty">
          <Bell className="size-8 text-gray-400" aria-hidden />
          <p className="mt-3 max-w-md text-gray-600">
            Booking updates, papers to sign and photos to submit show up here. Sign in, or book as a guest: your guest inbox is kept on the device you booked from.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <Link href="/login?next=%2Finbox" className={btnPrimary}>Sign in</Link>
            <Link href="/#search" className={btnSecondary}>Find a car</Link>
          </div>
        </div>
      </PageShell>
    );
  }

  const todo = inbox.groups.reduce((sum, g) => sum + openTaskCount(g.tasks), 0) + inbox.hostTasks.length + (inbox.profileMissing.length ? 1 : 0);
  const intro = [todo ? `${todo} to do` : "Nothing to do", inbox.unread ? `${inbox.unread} unread` : "all messages read"].join(" · ");

  return (
    <PageShell title="Inbox" intro={intro}>
      <div className="space-y-10">
        {inbox.mode === "guest" && (
          <p className="rounded-2xl border border-dashed border-gray-300 p-4 text-sm text-gray-600" data-testid="guest-inbox-note">
            Guest inbox for the reservations you made on this device. To see it anywhere, <Link href="/signup" className="font-medium text-gray-900 underline underline-offset-4">create an account</Link> with the email you used at checkout.
          </p>
        )}

        {(inbox.groups.length > 0 || inbox.hostTasks.length > 0 || inbox.profileMissing.length > 0) && (
          <section aria-labelledby="todo-heading" data-testid="inbox-tasks">
            <h2 id="todo-heading" className="mb-4 flex items-center gap-2 text-2xl"><ClipboardList className="size-5 text-accent" aria-hidden /> To do</h2>
            <div className="grid gap-4 lg:grid-cols-2">
              {inbox.profileMissing.length > 0 && (
                <article className={`${cardCls} flex flex-col border-red-200 p-5`} data-testid="profile-task">
                  <p className="flex items-center gap-2 text-xs font-medium uppercase tracking-[0.14em] text-red-700"><IdCard className="size-3.5" aria-hidden /> Required</p>
                  <h3 className="mt-1 text-lg font-semibold text-gray-900">Add your driver documents</h3>
                  <p className="text-sm text-gray-600">
                    Upload your {inbox.profileMissing.map((k) => DOCUMENT_LABELS[k].toLowerCase()).join(" and ")} to your profile. Every renter needs them, and they count for all of your trips.
                  </p>
                  <Link href="/account#documents" className={`${btnPrimary} mt-4 self-start text-sm`}>Upload documents <ArrowRight className="size-4" aria-hidden /></Link>
                </article>
              )}
              {inbox.groups.map((g) => {
                const left = openTaskCount(g.tasks);
                return (
                  <article key={g.bookingId} className={`${cardCls} flex flex-col p-5`} data-testid="task-group" data-reference={g.reference}>
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <h3 className="text-lg font-semibold text-gray-900">{g.vehicle}</h3>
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
                <article key={t.bookingId} className={`${cardCls} flex flex-col p-5`} data-testid="host-task">
                  <p className="flex items-center gap-2 text-xs font-medium uppercase tracking-[0.14em] text-gray-500"><KeyRound className="size-3.5" aria-hidden /> Your listing</p>
                  <h3 className="mt-1 text-lg font-semibold text-gray-900">{t.title}</h3>
                  <p className="text-sm text-gray-600">{t.detail}</p>
                  <Link href={t.href} className={`${btnPrimary} mt-4 self-start text-sm`}>Open reservation <ArrowRight className="size-4" aria-hidden /></Link>
                </article>
              ))}
            </div>
          </section>
        )}

        <section aria-labelledby="messages-heading">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h2 id="messages-heading" className="flex items-center gap-2 text-2xl"><Bell className="size-5 text-accent" aria-hidden /> Messages</h2>
            {inbox.unread > 0 && (
              <form action={inbox.mode === "guest" ? markGuestInboxReadAction : markNotificationsReadAction}>
                <button type="submit" className={btnSecondary}>Mark all as read</button>
              </form>
            )}
          </div>
          {inbox.notifications.length === 0 ? (
            <p className="text-sm text-gray-600">Booking updates and host replies will show up here.</p>
          ) : (
            <ul className="space-y-2" data-testid="inbox">
              {inbox.notifications.map((n) => (
                <li key={n.id} className={`${cardCls} flex gap-4 p-4 ${n.read_at ? "" : "border-accent/40 bg-accent-soft/40"}`} data-testid="notification" data-kind={n.kind}>
                  <span aria-hidden className={`mt-2 size-2 shrink-0 rounded-full ${n.read_at ? "bg-transparent" : "bg-accent"}`} />
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-gray-900">
                      {n.link ? <Link href={n.link} className="underline-offset-4 hover:underline">{n.title}</Link> : n.title}
                      {!n.read_at && <span className="sr-only"> (unread)</span>}
                    </p>
                    {n.body && <p className="mt-0.5 text-sm text-gray-600">{n.body}</p>}
                    <p className="mt-1 text-xs text-gray-500">{formatDateTime(n.created_at, "America/Los_Angeles")}</p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </PageShell>
  );
}
