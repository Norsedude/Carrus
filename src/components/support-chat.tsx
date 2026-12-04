"use client";

import { useActionState, useState, type ReactNode } from "react";
import { Send } from "lucide-react";
import { sendSupportMessageAction, type SupportState } from "@/app/actions/support";
import { Field, Notice, RequiredMark, RequiredNote, btnPrimary, btnSecondary, inputCls } from "@/components/ui";
import { SUPPORT, SUPPORT_TOPICS } from "@/lib/support";

function Bubble({ from, children }: { from: "agent" | "you"; children: ReactNode }) {
  const mine = from === "you";
  return (
    <div className={`flex ${mine ? "justify-end" : "justify-start"}`}>
      <div
        className={`max-w-[88%] rounded-2xl px-4 py-2.5 text-[0.95rem] leading-relaxed ${
          mine ? "rounded-br-md bg-accent text-accent-contrast" : "rounded-bl-md bg-accent-soft text-gray-900"
        }`}
      >
        {children}
      </div>
    </div>
  );
}

/** Chat-style contact form. "Send another message" remounts the form with a clean slate. */
export function SupportChat({ initial }: { initial: SupportState }) {
  const [round, setRound] = useState(0);
  return <ChatForm key={round} initial={initial} onReset={() => setRound((n) => n + 1)} />;
}

function ChatForm({ initial, onReset }: { initial: SupportState; onReset: () => void }) {
  const [state, action, pending] = useActionState(sendSupportMessageAction, initial);
  const e = state.fieldErrors;

  if (state.status === "sent") {
    const first = state.values.name.trim().split(/\s+/)[0] || "there";
    return (
      <div className="space-y-3" role="status" data-testid="support-sent">
        <Bubble from="you">
          <span className="whitespace-pre-wrap break-words">{state.values.message}</span>
        </Bubble>
        <Bubble from="agent">
          Thanks, {first}. We got your message{state.ticket ? <> (ticket <strong>#{state.ticket}</strong>)</> : null}. A Carrus agent will reply to{" "}
          <strong className="break-all">{state.values.email}</strong> {SUPPORT.replyTime}. If it’s urgent, call {SUPPORT.phoneDisplay}.
        </Bubble>
        <button type="button" onClick={onReset} className={btnSecondary}>
          Send another message
        </button>
      </div>
    );
  }

  return (
    <form action={action} noValidate className="space-y-4" data-testid="support-form">
      <Bubble from="agent">
        <span className="sm:whitespace-nowrap">Hi! Tell us what’s going on and we’ll reply by email.</span>
      </Bubble>

      <RequiredNote />
      {state.message && (
        <Notice tone="error">
          <span data-testid="support-message">{state.message}</span>
        </Notice>
      )}

      <fieldset>
        <legend className="mb-2 text-sm font-medium text-gray-800">What is this about?<RequiredMark /></legend>
        <div className="flex flex-wrap gap-2">
          {SUPPORT_TOPICS.map((t) => (
            <label key={t.value} className="cursor-pointer">
              <input type="radio" name="topic" value={t.value} defaultChecked={state.values.topic === t.value} className="peer sr-only" />
              <span className="inline-flex rounded-full border border-gray-300 px-4 py-1.5 text-[0.88rem] text-gray-700 hover:border-gray-900 peer-checked:border-accent peer-checked:bg-accent peer-checked:font-medium peer-checked:text-accent-contrast peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent">
                {t.label}
              </span>
            </label>
          ))}
        </div>
        {e.topic && <p className="mt-1.5 text-sm font-medium text-red-700">{e.topic}</p>}
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Your name" name="name" required autoComplete="name" defaultValue={state.values.name} error={e.name} />
        <Field label="Email for our reply" name="email" type="email" required autoComplete="email" defaultValue={state.values.email} error={e.email} />
      </div>

      <div>
        <div className="mb-1.5 flex items-baseline">
          <label htmlFor="support-message" className="block text-sm font-medium text-gray-800">
            Your message
          </label>
          <RequiredMark />
        </div>
        <textarea
          id="support-message"
          name="message"
          required
          rows={4}
          maxLength={2000}
          defaultValue={state.values.message}
          placeholder="Include your reservation number if you have one."
          aria-invalid={e.message ? true : undefined}
          aria-describedby={e.message ? "support-message-error" : undefined}
          className={`${inputCls} resize-y`}
        />
        {e.message && (
          <p id="support-message-error" className="mt-1 text-sm font-medium text-red-700">
            {e.message}
          </p>
        )}
      </div>

      {/* Honeypot: invisible to people, tempting to bots. */}
      <div aria-hidden className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
        <label>
          Website
          <input type="text" name="website" tabIndex={-1} autoComplete="off" />
        </label>
      </div>

      <button type="submit" disabled={pending} className={btnPrimary}>
        <Send className="size-4" aria-hidden /> {pending ? "Sending…" : "Send message"}
      </button>
    </form>
  );
}
