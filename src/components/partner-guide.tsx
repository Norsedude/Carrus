import Link from "next/link";
import { BadgeCheck, CalendarCheck, Camera, ClipboardCheck, FileText, KeyRound, Phone, Scale, ShieldCheck, Wallet } from "lucide-react";
import { cardCls, linkCls } from "@/components/ui";
import { SUPPORT } from "@/lib/support";

const STEPS = [
  { icon: Camera, title: "Add photos and documents", body: "Up to 8 photos of the exact car, cover shot first, plus its registration and proof of insurance." },
  { icon: FileText, title: "Describe the car", body: "Make, model, year, seats and a short description with the features renters ask about." },
  { icon: CalendarCheck, title: "Set price and availability", body: "Your daily rate, instant or request-to-book, and one or more windows when the car can be rented." },
  { icon: BadgeCheck, title: "Submit for review", body: "A Carrus administrator checks the listing, usually within a business day. You get an inbox notice either way." },
  { icon: KeyRound, title: "Get booked", body: "Approve requests, mark the car ready, and record its condition at return. Edit or pause the listing any time." },
];

/** The listing process, step by step (new listing page and the dashboard). */
export function ListingSteps({ compact }: { compact?: boolean }) {
  return (
    <ol className={`grid gap-3 ${compact ? "sm:grid-cols-2 xl:grid-cols-5" : "sm:grid-cols-2 lg:grid-cols-5"}`} aria-label="How listing works">
      {STEPS.map(({ icon: Icon, title, body }, i) => (
        <li key={title} className={`${cardCls} p-4`}>
          <span className="flex items-center gap-2">
            <span className="flex size-9 items-center justify-center rounded-xl bg-accent-soft text-accent"><Icon className="size-5" aria-hidden /></span>
            <span className="text-sm font-semibold text-accent">Step {i + 1}</span>
          </span>
          <p className="mt-3 font-medium text-gray-900">{title}</p>
          <p className="mt-1 text-sm text-gray-600">{body}</p>
        </li>
      ))}
    </ol>
  );
}

const FAQ = [
  {
    icon: ShieldCheck,
    q: "How do listing reviews work?",
    a: "Every new listing is checked by a Carrus administrator before it reaches search: that the photos show one specific car, the details match the registration, and the car is insured. Edits to an approved listing stay live. If a listing is not approved, the reason is in your inbox; fix it and submit again.",
  },
  {
    icon: CalendarCheck,
    q: "Instant booking or request to book?",
    a: "Instant listings are confirmed at checkout. With request to book you approve or decline each reservation within 24 hours; requests you do not answer expire and the renter is refunded. Booked days are blocked automatically, so a car is never double-booked.",
  },
  {
    icon: ClipboardCheck,
    q: "What happens at pickup and return?",
    a: "Before pickup you confirm the car is clean and fully fueled, and the renter photographs the exterior, fuel gauge and interior. At return you record damage, fuel and cleanliness with one photo each. The two records are compared side by side.",
  },
  {
    icon: Wallet,
    q: "Which fees can I charge at return?",
    a: "Fuel: $20.00 for each quarter tank below the level at pickup. Cleaning: $50.00 only if the car comes back Dirty and was not already Dirty at pickup; light dirt is normal wear. Damage is flagged as a change since pickup and handled through Carrus, never priced automatically.",
  },
  {
    icon: Scale,
    q: "What if a renter disputes a fee?",
    a: "Renters can dispute a return fee within 7 days. The fee is put on hold while an administrator compares the pickup and return records and photos, then either keeps it or reverses it. You are notified of the decision and the reason.",
  },
  {
    icon: Wallet,
    q: "Cancellations and payouts",
    a: "Renters cancel free until 24 hours before pickup; later, one day's rate is kept. If you cancel, the renter gets a full refund, so give them a reason. Payments are simulated in this version of Carrus: your dashboard shows booked revenue and fees, but no money is transferred yet.",
  },
];

/** Reference for partners: how Carrus works, the fee rules, and how to reach support. */
export function PartnerHandbook() {
  return (
    <section aria-labelledby="handbook-heading" className="space-y-4">
      <div>
        <h2 id="handbook-heading" className="text-2xl text-gray-900">Partner handbook</h2>
        <p className="mt-1 text-sm text-gray-600">The rules every Carrus partner works by, for when you or a renter has a question. The full overview is on <Link href="/join-the-fleet" className={linkCls}>Join the fleet</Link>.</p>
      </div>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <ul className="space-y-2">
          {FAQ.map(({ icon: Icon, q, a }) => (
            <li key={q}>
              <details className={`${cardCls} group p-4`}>
                <summary className="flex cursor-pointer list-none items-center gap-3 font-medium text-gray-900 [&::-webkit-details-marker]:hidden">
                  <Icon className="size-5 shrink-0 text-accent" aria-hidden />
                  <span className="flex-1">{q}</span>
                  <span aria-hidden className="text-gray-500 transition-transform group-open:rotate-45">+</span>
                </summary>
                <p className="mt-3 pl-8 text-sm leading-relaxed text-gray-700">{a}</p>
              </details>
            </li>
          ))}
        </ul>
        <div className="h-fit rounded-2xl bg-accent-soft p-5 text-sm text-gray-700">
          <p className="flex items-center gap-2 text-lg font-medium text-gray-900"><Phone className="size-5 text-accent" aria-hidden /> Partner support</p>
          <p className="mt-2">Questions about a reservation, a renter, a fee or your listing:</p>
          <a href={`tel:${SUPPORT.phoneTel}`} className="mt-3 block font-display text-2xl font-semibold text-gray-900 underline-offset-4 hover:underline">{SUPPORT.phoneDisplay}</a>
          <dl className="mt-3 space-y-1">
            {SUPPORT.hours.map((h) => (
              <div key={h.days} className="flex justify-between gap-4"><dt>{h.days}</dt><dd className="tabular-nums">{h.time}</dd></div>
            ))}
          </dl>
          <p className="mt-3">Or message the team from <Link href="/#support" className={linkCls}>Need help?</Link>; replies come by email {SUPPORT.replyTime}.</p>
        </div>
      </div>
    </section>
  );
}
