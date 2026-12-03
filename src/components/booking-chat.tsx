"use client";

import { useActionState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { MessageCircle } from "lucide-react";
import type { FormState } from "@/app/actions/auth";
import { sendMessageAction } from "@/app/actions/messages";
import { btnPrimary, cardCls, inputCls } from "@/components/ui";
import { formatDateTime } from "@/lib/time";
import type { ChatMessage } from "@/server/messages/service";

const empty: FormState = { fieldErrors: {}, values: {} };
/** New messages appear without a manual reload while the page is open. */
const REFRESH_MS = 15_000;

/**
 * The conversation between a reservation's customer and its host. "viewer" is
 * the side reading it; their own messages sit on the right.
 */
export function BookingChat({
  bookingId,
  viewer,
  otherName,
  messages,
  open,
  timeZone,
}: {
  bookingId: string;
  viewer: "customer" | "partner";
  otherName: string;
  messages: ChatMessage[];
  open: boolean;
  timeZone: string;
}) {
  const [state, action, pending] = useActionState(sendMessageAction, empty);
  const router = useRouter();
  const listRef = useRef<HTMLOListElement>(null);

  useEffect(() => {
    if (!open) return;
    const id = setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, REFRESH_MS);
    return () => clearInterval(id);
  }, [open, router]);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [messages.length]);

  const error = state.fieldErrors.body ?? (state.tone === "error" ? state.message : undefined);
  return (
    <section id="messages" className={`${cardCls} scroll-mt-28 p-5`} aria-labelledby="chat-heading" data-testid="booking-chat">
      <h2 id="chat-heading" className="flex items-center gap-2 text-lg font-semibold text-gray-900">
        <MessageCircle className="size-4 text-accent" aria-hidden /> {viewer === "customer" ? `Chat with ${otherName}` : `Chat with ${otherName} (renter)`}
      </h2>
      {messages.length === 0 ? (
        <p className="mt-3 text-sm text-gray-600">
          {viewer === "customer"
            ? "Questions about pickup, the car or your trip? Message your host here."
            : "Message the renter about pickup, keys or the return."}
        </p>
      ) : (
        <ol ref={listRef} className="mt-3 max-h-96 space-y-2 overflow-y-auto pr-1" aria-live="polite" data-testid="chat-messages">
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
      )}
      {open ? (
        <form action={action} className="mt-4 space-y-2" noValidate>
          <input type="hidden" name="bookingId" value={bookingId} />
          <input type="hidden" name="as" value={viewer} />
          <label htmlFor="chat-body" className="sr-only">Message</label>
          <textarea
            key={state.values.sentAt ?? "draft"}
            id="chat-body"
            name="body"
            rows={2}
            maxLength={2000}
            defaultValue={state.values.body}
            placeholder={`Message ${otherName}`}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? "chat-error" : undefined}
            className={inputCls}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                e.currentTarget.form?.requestSubmit();
              }
            }}
          />
          {error && <p id="chat-error" className="text-sm font-medium text-red-700">{error}</p>}
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs text-gray-500">Enter to send, Shift+Enter for a new line. Never share card numbers or passwords.</p>
            <button type="submit" disabled={pending} className={btnPrimary}>{pending ? "Sending…" : "Send"}</button>
          </div>
        </form>
      ) : (
        <p className="mt-3 text-sm text-gray-600" data-testid="chat-closed">Messaging is closed for this reservation.</p>
      )}
    </section>
  );
}
