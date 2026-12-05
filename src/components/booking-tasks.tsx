import Link from "next/link";
import { AlertCircle, ArrowUpRight, CheckCircle2, Clock3 } from "lucide-react";
import type { BookingContext } from "@/server/messages/context";

export function BookingTasks({ context }: { context: BookingContext }) {
  const action = context.steps.filter((s) => s.status === "action");
  const ordered = [...action, ...context.steps.filter((s) => s.status === "waiting"), ...context.steps.filter((s) => s.status === "done")];
  return <section className="flex min-h-0 flex-1 flex-col" aria-labelledby="booking-tasks-heading" data-testid="booking-tasks" data-booking={context.booking.id}>
    <div className={`shrink-0 border-b px-4 py-3 ${action.length ? "border-amber-200 bg-amber-50" : "border-gray-100"}`}>
      <h2 id="booking-tasks-heading" className="flex items-center gap-2 text-sm font-semibold text-gray-900">{action.length ? <AlertCircle className="size-4 text-amber-700" aria-hidden /> : <CheckCircle2 className="size-4 text-emerald-700" aria-hidden />}{action.length ? `Action needed · ${action.length}` : "Booking steps"}</h2>
      <p className="mt-1 text-xs text-gray-600">Only {context.booking.reference}</p>
    </div>
    <div className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain p-3">
      {ordered.length === 0 && <div className="rounded-xl bg-emerald-50 p-4 text-sm text-emerald-800"><CheckCircle2 className="mb-2 size-5" aria-hidden /><p className="font-semibold">{context.booking.state === "completed" ? "All set" : "No steps remaining"}</p><p className="mt-1 text-xs">Your booking history stays in this conversation.</p></div>}
      {ordered.map((step) => <article key={step.key} data-testid="booking-task" data-status={step.status} className={`rounded-xl border p-3 ${step.status === "action" ? "border-amber-300 border-l-4 bg-amber-50/60" : "border-gray-200"}`}>
        <p className={`mb-1 flex items-center gap-1 text-[11px] font-semibold ${step.status === "action" ? "text-amber-800" : step.status === "done" ? "text-emerald-700" : "text-gray-500"}`}>
          {step.status === "action" ? <AlertCircle className="size-3" aria-hidden /> : step.status === "done" ? <CheckCircle2 className="size-3" aria-hidden /> : <Clock3 className="size-3" aria-hidden />}
          {step.status === "action" ? "DO NEXT" : step.status === "done" ? "Complete" : "Waiting"}
        </p>
        <h3 className="text-sm font-semibold text-gray-900">{step.title}</h3>
        <p className="mt-1 text-xs text-gray-600">{step.detail}</p>
        {step.status === "action" && <Link href={step.href} className="mt-3 inline-flex items-center gap-1 rounded-lg bg-gray-900 px-3 py-2 text-xs font-semibold text-white">Go to task <ArrowUpRight className="size-3" aria-hidden /></Link>}
      </article>)}
    </div>
  </section>;
}
