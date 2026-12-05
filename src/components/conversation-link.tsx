import Link from "next/link";
import { ArrowUpRight, MessageCircle } from "lucide-react";
import { cardCls, btnPrimary } from "@/components/ui";

export function ConversationLink({ bookingId }: { bookingId: string }) {
  return (
    <section id="messages" className={`${cardCls} scroll-mt-28 p-5`} aria-label="Reservation conversation">
      <h2 className="flex items-center gap-2 text-lg font-semibold"><MessageCircle className="size-4 text-accent" aria-hidden /> Your conversation</h2>
      <p className="mt-2 text-sm text-gray-600">Discuss pickup, keys and your trip. Your messages and past conversations stay in Inbox.</p>
      <Link href={`/inbox/${bookingId}`} className={`${btnPrimary} mt-4`} data-testid="open-conversation">Open conversation <ArrowUpRight className="size-4" aria-hidden /></Link>
    </section>
  );
}
