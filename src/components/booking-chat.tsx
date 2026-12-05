"use client";

import { startTransition, useActionState, useContext, useEffect, useLayoutEffect, useRef, type ReactNode } from "react";
import { Avatar } from "@/components/avatar";
import { InboxChatVisible } from "@/components/inbox-workspace";
import { BookingSummary, OpeningMessages } from "@/components/booking-context";
import type { BookingContext } from "@/server/messages/context";
import type { FormState } from "@/app/actions/auth";
import { markConversationReadAction, sendMessageAction } from "@/app/actions/messages";
import { btnPrimary, inputCls } from "@/components/ui";
import { formatDateTime } from "@/lib/time";
import type { ChatMessage } from "@/server/messages/service";

const empty: FormState = { fieldErrors: {}, values: {} };

/**
 * The conversation between a reservation's customer and its host. "viewer" is
 * the side reading it; their own messages sit on the right.
 */
export function BookingChat({
  bookingId,
  viewer,
  otherName,
  otherAvatarUrl,
  reservationLabel,
  headerActions,
  historyControl,
  bookingContext,
  messages,
  open,
  timeZone,
}: {
  bookingId: string;
  viewer: "customer" | "partner";
  otherName: string;
  otherAvatarUrl?: string | null;
  reservationLabel?: string;
  headerActions?: ReactNode;
  historyControl?: ReactNode;
  bookingContext?: Pick<BookingContext, "booking" | "openings">;
  messages: ChatMessage[];
  open: boolean;
  timeZone: string;
}) {
  const [state, action, pending] = useActionState(sendMessageAction, empty);
  const visible = useContext(InboxChatVisible);
  const listRef = useRef<HTMLOListElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const latest = messages.at(-1);
  const latestCreatedAt = latest?.createdAt;
  const latestId = latest?.id;
  const scrollState = useRef<{ height: number; latestId: string | undefined } | null>(null);

  useEffect(() => {
    const read = () => {
      if (visible && latestCreatedAt && document.visibilityState === "visible") {
        startTransition(() => { void markConversationReadAction(bookingId, latestCreatedAt); });
      }
    };
    read();
    document.addEventListener("visibilitychange", read);
    return () => document.removeEventListener("visibilitychange", read);
  }, [bookingId, latestCreatedAt, visible]);

  useLayoutEffect(() => {
    const list = listRef.current;
    if (!list) return;
    const previous = scrollState.current;
    if (!previous) list.scrollTop = messages.length ? list.scrollHeight : 0;
    else if (previous.latestId === latestId) list.scrollTop += list.scrollHeight - previous.height;
    else if (previous.height - list.clientHeight - list.scrollTop < 80) list.scrollTop = list.scrollHeight;
    scrollState.current = { height: list.scrollHeight, latestId };
  }, [messages.length, latestId]);

  const error = state.fieldErrors.body ?? (state.tone === "error" ? state.message : undefined);
  return (
    <section id="messages" className="flex min-h-0 flex-1 flex-col overflow-hidden bg-white" aria-labelledby="chat-heading" data-testid="booking-chat">
      <div className="flex shrink-0 items-center gap-3 border-b border-gray-100 px-4 py-4 sm:px-5">
        <Avatar url={otherAvatarUrl} name={otherName} className="size-12 text-sm" />
        <div className="min-w-0 flex-1"><h2 id="chat-heading" className="truncate text-lg font-semibold text-gray-900">{otherName}</h2>
          {reservationLabel && <p className="mt-0.5 truncate text-xs text-gray-500">{reservationLabel}</p>}
        </div>
        <div className="shrink-0">{headerActions}</div>
      </div>
      {historyControl && <div className="shrink-0 border-b border-gray-100 px-4 py-2 text-center">{historyControl}</div>}
        <ol ref={listRef} className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain px-4 py-5 sm:px-5" aria-live="polite" data-testid="chat-messages">
          {bookingContext && <BookingSummary booking={bookingContext.booking} />}
          {bookingContext && <OpeningMessages openings={bookingContext.openings} viewer={viewer} open={open} onUse={(body) => { if (inputRef.current) { inputRef.current.value = body; inputRef.current.focus(); } }} />}
          {messages.map((m) => {
            const mine = m.senderRole === viewer;
            return (
              <li key={m.id} className={`flex ${mine ? "justify-end" : "justify-start"}`} data-testid="chat-message" data-role={m.senderRole}>
                <div className={`max-w-[85%] rounded-2xl px-3.5 py-2 text-sm ${mine ? "bg-gray-900 text-white" : "bg-gray-100 text-gray-900"}`}>
                  <p className="sr-only">{mine ? "You" : otherName}:</p>
                  <p className="whitespace-pre-wrap break-words">{m.body}</p>
                  <p className={`mt-1 text-[11px] ${mine ? "text-white/70" : "text-gray-500"}`}>{formatDateTime(m.createdAt, timeZone)}</p>
                </div>
              </li>
            );
          })}
        </ol>
      {open ? (
        <form action={action} className="shrink-0 space-y-2 border-t border-gray-100 p-3 sm:p-4" noValidate>
          <input type="hidden" name="bookingId" value={bookingId} />
          <input type="hidden" name="as" value={viewer} />
          <label htmlFor="chat-body" className="sr-only">Message</label>
          <textarea
            ref={inputRef}
            key={state.values.sentAt ?? "draft"}
            id="chat-body"
            name="body"
            rows={2}
            maxLength={2000}
            defaultValue={state.values.body}
            placeholder={`Message ${otherName}`}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? "chat-error" : undefined}
            className={`${inputCls} min-h-16 max-h-48 resize-y`}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && !pending) {
                e.preventDefault();
                e.currentTarget.form?.requestSubmit();
              }
            }}
          />
          {error && <p id="chat-error" className="text-sm font-medium text-red-700">{error}</p>}
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs text-gray-500">Shift+Enter for a new line</p>
            <button type="submit" disabled={pending} className={btnPrimary}>{pending ? "Sending…" : "Send"}</button>
          </div>
        </form>
      ) : (
        <p className="shrink-0 border-t border-gray-100 px-4 py-4 text-sm text-gray-500" data-testid="chat-closed">Messaging is closed for this reservation.</p>
      )}
    </section>
  );
}
