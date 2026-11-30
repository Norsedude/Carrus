import { Clock, MessageCircle, Phone } from "lucide-react";
import type { SupportState } from "@/app/actions/support";
import { SupportChat } from "@/components/support-chat";
import { cardCls } from "@/components/ui";
import { getSessionUser } from "@/lib/auth/session";
import { SUPPORT } from "@/lib/support";

const FIXTURE_SUFFIX = / \((CUSTOMER|PARTNER)-\d+\)$/;

/** Bottom of the home page: chat with the support team, or call. */
export async function SupportSection() {
  const user = await getSessionUser();
  const initial: SupportState = {
    status: "idle",
    fieldErrors: {},
    values: { name: (user?.displayName ?? "").replace(FIXTURE_SUFFIX, ""), email: user?.email ?? "", topic: "", message: "" },
  };

  return (
    <section id="support" aria-labelledby="support-heading" className="scroll-mt-24">
      <div className="max-w-2xl">
        <h2 id="support-heading" className="text-4xl sm:text-5xl">
          Need help?
        </h2>
        <p className="mt-3 text-[1.05rem] leading-relaxed text-gray-600">
          Questions about a booking, a payment or a listing? Message our team or give us a call.
        </p>
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-[1.35fr_1fr]">
        <div className={`${cardCls} p-6 sm:p-7`}>
          <h3 className="flex items-center gap-2.5 text-2xl text-gray-900">
            <MessageCircle className="size-6 text-accent" aria-hidden /> Chat with an agent
          </h3>
          <p className="mb-5 mt-1 text-[0.95rem] text-gray-600">Replies go to your email, usually {SUPPORT.replyTime}.</p>
          <SupportChat initial={initial} />
        </div>

        <div className="flex flex-col rounded-2xl bg-accent-soft p-6 sm:p-7">
          <h3 className="flex items-center gap-2.5 text-2xl text-gray-900">
            <Phone className="size-6 text-accent" aria-hidden /> Call us
          </h3>
          <p className="mt-1 text-[0.95rem] text-gray-600">Best for urgent pickup or return problems.</p>
          <a
            href={`tel:${SUPPORT.phoneTel}`}
            className="mt-5 font-display text-4xl font-semibold tracking-[-0.02em] text-gray-900 underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent sm:text-[2.6rem]"
          >
            {SUPPORT.phoneDisplay}
          </a>
          <div className="mt-6 border-t hairline pt-5">
            <p className="flex items-center gap-2 text-sm font-medium text-gray-900">
              <Clock className="size-4 text-accent" aria-hidden /> Support hours
            </p>
            <dl className="mt-2 space-y-1 text-[0.95rem] text-gray-700">
              {SUPPORT.hours.map((h) => (
                <div key={h.days} className="flex justify-between gap-4">
                  <dt>{h.days}</dt>
                  <dd className="tabular-nums">{h.time}</dd>
                </div>
              ))}
            </dl>
          </div>
          <p className="mt-auto pt-6 text-sm text-gray-600">Have your reservation number ready. You can find it under Trips.</p>
        </div>
      </div>
    </section>
  );
}
