import { ChevronDown } from "lucide-react";
import { Reveal } from "@/components/reveal";
import { FAQS } from "@/lib/faq";

/** Home page FAQ. Uses native <details>, so it works without JavaScript and with a keyboard. */
export function FaqSection() {
  return (
    <Reveal>
      <section id="faq" aria-labelledby="faq-heading" className="scroll-mt-24" data-testid="homepage-faq">
        <h2 id="faq-heading" className="text-4xl sm:text-5xl">
          Frequently asked questions
        </h2>
        <p className="mt-3 text-sm text-gray-600">About this Carrus prototype. Bookings and payments are simulated.</p>
        <div className="mt-8 max-w-3xl space-y-3">
          {FAQS.map((f) => (
            <details key={f.question} className="group rounded-2xl border hairline bg-white open:shadow-sm">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 rounded-2xl px-5 py-4 text-left text-[1.05rem] font-medium text-gray-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent [&::-webkit-details-marker]:hidden">
                {f.question}
                <ChevronDown className="size-5 shrink-0 text-gray-500 transition-transform duration-300 group-open:rotate-180" aria-hidden />
              </summary>
              <p className="px-5 pb-5 leading-relaxed text-gray-700">{f.answer}</p>
            </details>
          ))}
        </div>
      </section>
    </Reveal>
  );
}
