import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { MessageCircle } from "lucide-react";
import { InboxDashboard } from "@/components/inbox-dashboard";
import { BookingTasks } from "@/components/booking-tasks";
import { loadBookingContext, type BookingContext } from "@/server/messages/context";
import { BookingChat } from "@/components/booking-chat";
import { Conversations } from "@/components/conversations";
import { InboxTasks, InboxUpdates } from "@/components/inbox-activity";
import { InboxWorkspace } from "@/components/inbox-workspace";
import { btnPrimary, btnSecondary } from "@/components/ui";
import { getSessionUser } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/server";
import { expirePendingRequests } from "@/server/booking/requests";
import type { VehicleSnapshot } from "@/server/booking/service";
import { loadInbox } from "@/server/inbox";
import { getConversationAccess, loadConversations } from "@/server/messages/conversations";
import { chatOpen, getMessagePage } from "@/server/messages/service";

export type InboxQuery = { page?: string; view?: string; history?: string };

async function ConversationThread({ id, history, listQuery, access, context }: {
  id: string; history?: string; listQuery: string;
  access: NonNullable<Awaited<ReturnType<typeof getConversationAccess>>>; context: BookingContext;
}) {
  const { booking, viewer, reservationHref, person } = access;
  const v = booking.vehicle_snapshot as unknown as VehicleSnapshot;
  const parsed = Number(history);
  const pages = Number.isSafeInteger(parsed) && parsed > 0 ? parsed : 1;
  const { messages, hasOlder } = await getMessagePage(createAdminClient(), id, pages * 100);
  return <BookingChat key={id} bookingId={id} viewer={viewer} otherName={person.name} otherAvatarUrl={person.avatarUrl}
    bookingContext={{ booking: context.booking, openings: context.openings }} reservationLabel={`${v.make} ${v.model} · ${booking.reference}`} messages={messages}
    headerActions={<Link href={reservationHref} className="text-xs font-medium text-gray-600 underline-offset-4 hover:underline">View reservation</Link>}
    historyControl={hasOlder ? <Link href={`/inbox/${id}?history=${pages + 1}${listQuery ? `&${listQuery}` : ""}`} scroll={false} className="text-xs font-medium text-gray-600 underline-offset-4 hover:underline">Load older messages</Link> : undefined}
    open={chatOpen({ state: booking.state!, returned_at: booking.returned_at, return_at: booking.return_at! }, new Date())} timeZone={v.timeZone} />;
}

export async function InboxPageContent({ query, id }: { query: InboxQuery; id?: string }) {
  await expirePendingRequests();
  const parsed = Number(query.page);
  const page = Number.isSafeInteger(parsed) && parsed > 0 ? parsed : 1;
  const view = query.view === "active" || query.view === "history" ? query.view : "all";
  const [inbox, conversations, access] = await Promise.all([loadInbox(), loadConversations(page, view), id ? getConversationAccess(id) : Promise.resolve(null)]);
  if (id && !access) {
    if (!(await getSessionUser())) redirect(`/login?next=${encodeURIComponent(`/inbox/${id}`)}`);
    notFound();
  }
  const context = id && access ? await loadBookingContext(createAdminClient(), id, access.viewer, access.reservationHref, access.actorId) : null;
  const updateInbox = context ? { ...inbox, notifications: context.updates, unread: context.updates.filter((n) => !n.read_at).length } : inbox;
  const activeTasks = conversations.conversations.filter((c) => c.state === "active").map((c) => {
    const vehicle = c.vehicle_snapshot as unknown as VehicleSnapshot;
    return { bookingId: c.id!, title: `${c.viewer === "partner" ? "Complete return inspection" : "Arrange your return"} · ${c.reference}`, detail: `${vehicle.make} ${vehicle.model}`, href: `/inbox/${c.id}` };
  });
  const backHref = view === "all" && page === 1 ? "/inbox" : `/inbox?view=${view}&page=${page}`;
  const listQuery = view === "all" && page === 1 ? "" : `view=${view}&page=${page}`;
  return <InboxWorkspace activeId={id} unread={inbox.unread} guest={inbox.mode === "guest"} backHref={backHref}
    sidebar={<Conversations result={conversations} page={page} view={view} activeId={id} />}
    tasks={context ? <BookingTasks context={context} /> : <InboxTasks inbox={inbox} extraTasks={activeTasks} />} updates={<InboxUpdates inbox={updateInbox} bookingId={id} />}>
    {id && access && context ? <ConversationThread id={id} access={access} context={context} history={query.history} listQuery={listQuery} /> : inbox.mode !== "none" ? <InboxDashboard inbox={inbox} result={conversations} extraTasks={activeTasks} /> : (
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 p-8 text-center" data-testid={inbox.mode === "none" ? "inbox-empty" : "conversation-placeholder"}>
        <MessageCircle className="size-9 text-gray-300" aria-hidden />
        <h2 className="text-lg font-semibold text-gray-900">{inbox.mode === "none" ? "Your messages live here" : "Choose a conversation"}</h2>
        <p className="max-w-xs text-sm text-gray-500">{inbox.mode === "none" ? "Sign in or book a car to get started." : "Select a host or renter on the left."}</p>
        {inbox.mode === "none" && <div className="mt-2 flex flex-wrap justify-center gap-2"><Link href="/login?next=%2Finbox" className={btnPrimary}>Sign in</Link><Link href="/#search" className={btnSecondary}>Find a car</Link></div>}
      </div>
    )}
  </InboxWorkspace>;
}
