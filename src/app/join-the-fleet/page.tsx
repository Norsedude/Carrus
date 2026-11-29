import { randomInt } from "node:crypto";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, BadgeCheck, CalendarCheck, Camera, ShieldCheck, Star, Wallet } from "lucide-react";
import { FleetApplicationForm } from "@/components/partner-forms";
import { GarageArt, KeyArt, ReceiptArt, RoadArt } from "@/components/illustrations";
import { Reveal } from "@/components/reveal";
import { Notice, StateBadge, btnPrimary, btnSecondary, cardCls, eyebrowCls } from "@/components/ui";
import { getSessionUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Join the Fleet" };

const PHOTOS = [
  { src: "/vehicles/ford-mustang.jpg", label: "Ford Mustang", rate: "$89/day" },
  { src: "/vehicles/toyota-land-cruiser.jpg", label: "Toyota Land Cruiser", rate: "$119/day" },
  { src: "/vehicles/land-rover-defender.jpg", label: "Land Rover Defender", rate: "$139/day" },
  { src: "/vehicles/bmw-m2.jpg", label: "BMW M2", rate: "$129/day" },
  { src: "/vehicles/ford-explorer.jpg", label: "Ford Explorer", rate: "$84/day" },
  { src: "/vehicles/mclaren-720s.jpg", label: "McLaren 720S", rate: "$499/day" },
];

// Sample testimonials written for this class demo. They are labeled as
// examples on the page and are not reviews from real people.
const SAMPLE_REVIEWS = [
  { name: "Priya", role: "Host · Santa Clara", car: "2022 Tesla Model Y", stars: 5, text: "Listing took ten minutes. Renters see the full price, so I stopped getting surprise questions about fees." },
  { name: "Marcus", role: "Renter · SJC pickup", car: "Ford Explorer", stars: 5, text: "The exact car in the photos was waiting at the airport. Pickup check took two minutes on my phone." },
  { name: "Elena", role: "Host · Palo Alto", car: "Toyota RAV4", stars: 4, text: "Request-to-book lets me approve each driver. The calendar keeps my weekends blocked for family trips." },
  { name: "Jordan", role: "Renter · San Francisco", car: "Ford Mustang", stars: 5, text: "Compared three cars side by side, added gas to the trip total, and booked. No hidden fees at the counter." },
  { name: "Bay Area Rides", role: "Fleet partner · 12 cars", car: "Mixed fleet", stars: 5, text: "One schedule per car means no double bookings. The dashboard shows what's out on rental at a glance." },
  { name: "Sam", role: "Renter · San Jose", car: "Honda CR-V", stars: 4, text: "Cancelled a day early with a full refund, then rebooked a bigger car for the same dates." },
];

const BENEFITS = [
  { icon: Wallet, title: "Set your own rate", body: "Pick a daily price; renters always see the full itemized total." },
  { icon: CalendarCheck, title: "Your calendar", body: "Open as many availability windows as you like. Booked days lock automatically." },
  { icon: ShieldCheck, title: "Approve drivers", body: "Instant booking, or request-to-book so you accept each trip." },
  { icon: Camera, title: "Photo records", body: "Pickup condition checks with timestamped photos protect both sides." },
];

const STEPS = [
  { art: KeyArt, title: "Create an account", body: "Free, two minutes." },
  { art: ReceiptArt, title: "Apply as a partner", body: "An administrator verifies you." },
  { art: RoadArt, title: "List your car", body: "Photos, rate, availability." },
  { art: GarageArt, title: "Get booked", body: "Approve, hand over keys, done." },
];

function shuffled<T>(items: T[]): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export default async function JoinTheFleetPage({ searchParams }: { searchParams: Promise<{ submitted?: string }> }) {
  const { submitted } = await searchParams;
  const user = await getSessionUser();
  const db = await createClient();
  const partner = user
    ? (await db.from("partners").select("id, display_name, verification_status").eq("owner_user_id", user.id).maybeSingle()).data
    : null;
  const application = partner
    ? (await db.from("partner_applications").select("submitted_at, decision_reason").eq("partner_id", partner.id).maybeSingle()).data
    : null;
  const photos = shuffled(PHOTOS);
  const reviews = shuffled(SAMPLE_REVIEWS).slice(0, 3);

  return (
    <main className="flex-1">
      {/* Hero */}
      <section className="mx-auto grid max-w-6xl items-center gap-10 px-4 pt-12 sm:px-6 sm:pt-16 lg:grid-cols-[1fr_1.1fr]">
        <div>
          <p className={eyebrowCls}>Carrus fleet</p>
          <h1 className="mt-5 text-[clamp(2.6rem,6vw,4.75rem)] leading-[0.98] tracking-[-0.035em]">Your car, <span className="text-accent">working</span> while you&apos;re not.</h1>
          <p className="mt-5 max-w-md text-lg text-gray-600">List the exact car you own. Renters book that car, at your price, on your schedule.</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <a href="#apply" className={btnPrimary}>Start listing <ArrowRight className="size-4" aria-hidden /></a>
            <Link href="/demo" className={btnSecondary}>Try the demo partner</Link>
          </div>
        </div>
        <div className="grid grid-cols-6 grid-rows-2 gap-3" aria-label="Cars listed on Carrus">
          {photos.slice(0, 3).map((p, i) => (
            <figure key={p.src} className={`photo-luxe group relative overflow-hidden rounded-2xl ${i === 0 ? "col-span-4 row-span-2 aspect-[4/5] sm:aspect-auto" : "col-span-2 aspect-square"}`}>
              <Image src={p.src} alt={p.label} fill sizes="(min-width: 1024px) 30vw, 60vw" className="object-cover" priority={i === 0} />
              <figcaption className="absolute inset-x-2 bottom-2 rounded-full bg-black/55 px-3 py-1 text-xs text-white backdrop-blur">
                {p.label} · {p.rate}
              </figcaption>
            </figure>
          ))}
        </div>
      </section>

      <div className="mx-auto max-w-6xl space-y-24 px-4 pt-20 sm:px-6">
        {/* Benefits */}
        <ul className="grid gap-px overflow-hidden rounded-3xl border hairline bg-[var(--hairline)] sm:grid-cols-2 lg:grid-cols-4">
          {BENEFITS.map(({ icon: Icon, title, body }, i) => (
            <Reveal as="li" key={title} delay={i * 80} className="group list-none bg-surface p-6">
              <span className="icon-tile flex size-12 items-center justify-center rounded-xl bg-accent-soft text-accent"><Icon className="size-6" aria-hidden /></span>
              <h2 className="mt-4 text-lg">{title}</h2>
              <p className="mt-1 text-sm text-gray-600">{body}</p>
            </Reveal>
          ))}
        </ul>

        {/* Steps */}
        <section aria-labelledby="steps-heading">
          <h2 id="steps-heading" className="text-center text-4xl sm:text-5xl">How onboarding works</h2>
          <ol className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map(({ art: Art, title, body }, i) => (
              <Reveal as="li" key={title} delay={i * 100} className="group list-none text-center">
                <div className="lift flex aspect-[4/3] items-center justify-center rounded-3xl bg-accent-soft p-6">
                  <Art className="h-full w-full text-gray-900 transition-transform duration-700 group-hover:scale-105" />
                </div>
                <h3 className="mt-4 text-lg"><span className="mr-2 text-accent">0{i + 1}</span>{title}</h3>
                <p className="mt-1 text-sm text-gray-600">{body}</p>
              </Reveal>
            ))}
          </ol>
        </section>

        {/* More cars */}
        <section aria-labelledby="gallery-heading">
          <h2 id="gallery-heading" className="text-4xl sm:text-5xl">Cars on Carrus</h2>
          <ul className="mt-8 grid grid-cols-2 gap-4 md:grid-cols-3">
            {photos.slice(3).map((p, i) => (
              <Reveal as="li" key={p.src} delay={i * 90} className="list-none">
                <figure className="photo-luxe lift relative aspect-[4/3] overflow-hidden rounded-2xl">
                  <Image src={p.src} alt={p.label} fill sizes="(min-width: 768px) 33vw, 50vw" className="object-cover" />
                  <figcaption className="absolute inset-x-2 bottom-2 rounded-full bg-black/55 px-3 py-1 text-xs text-white backdrop-blur">{p.label} · {p.rate}</figcaption>
                </figure>
              </Reveal>
            ))}
          </ul>
        </section>

        {/* Sample reviews */}
        <section aria-labelledby="reviews-heading">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <h2 id="reviews-heading" className="text-4xl sm:text-5xl">What hosts and renters say</h2>
            <p className="rounded-full border border-gray-300 px-3 py-1 text-xs text-gray-600" data-testid="sample-reviews-note">Sample reviews · demo content, not real customers</p>
          </div>
          <ul className="mt-8 grid gap-5 md:grid-cols-3">
            {reviews.map((r, i) => (
              <Reveal as="li" key={r.name} delay={i * 100} className={`${cardCls} lift list-none p-6`}>
                <p className="flex gap-0.5" aria-label={`${r.stars} out of 5 stars`}>
                  {Array.from({ length: 5 }, (_, s) => (
                    <Star key={s} className={`size-4 ${s < r.stars ? "fill-accent text-accent" : "text-gray-300"}`} aria-hidden />
                  ))}
                </p>
                <blockquote className="mt-4 text-gray-800">&ldquo;{r.text}&rdquo;</blockquote>
                <p className="mt-5 flex items-center gap-3 text-sm">
                  <span aria-hidden className="flex size-9 items-center justify-center rounded-full bg-accent-soft font-display font-semibold text-accent">{r.name[0]}</span>
                  <span>
                    <span className="block font-semibold text-gray-900">{r.name}</span>
                    <span className="text-gray-500">{r.role} · {r.car}</span>
                  </span>
                </p>
              </Reveal>
            ))}
          </ul>
        </section>

        {/* Apply */}
        <section id="apply" aria-labelledby="apply-heading" className="grid scroll-mt-28 gap-8 lg:grid-cols-[1fr_1.2fr]">
          <div>
            <h2 id="apply-heading" className="text-4xl sm:text-5xl">{partner ? "Your application" : "Apply"}</h2>
            <p className="mt-3 text-gray-600">Applying doesn&apos;t change how you rent as a customer. An administrator reviews each partner and each listing before it goes public.</p>
            <p className="mt-6 flex items-center gap-2 text-sm text-gray-600"><BadgeCheck className="size-4 text-accent" aria-hidden /> Verified partners get a badge on every listing.</p>
            <GarageArt className="mt-8 hidden h-40 w-56 text-gray-900 lg:block" />
          </div>
          <div className={`${cardCls} p-6`}>
            {!user && (
              <div className="space-y-3">
                <p className="text-sm text-gray-700">Sign in or create an account to apply.</p>
                <div className="flex flex-wrap gap-2">
                  <Link href="/signup?next=/join-the-fleet" className={btnPrimary}>Create an account</Link>
                  <Link href="/login?next=/join-the-fleet" className={btnSecondary}>Sign in</Link>
                </div>
              </div>
            )}
            {user && !partner && <FleetApplicationForm email={user.email} />}
            {partner && (
              <div className="space-y-3 text-sm text-gray-700" data-testid="application-status">
                {submitted && <Notice tone="success">Application submitted. An administrator will review it.</Notice>}
                <p className="flex flex-wrap items-center gap-2">
                  <span className="font-medium text-gray-900">{partner.display_name}</span>
                  <StateBadge state={partner.verification_status} />
                </p>
                {partner.verification_status === "pending" && <p>Your application is waiting for an administrator. You cannot list vehicles until it is approved.</p>}
                {partner.verification_status === "verified" && (
                  <>
                    <p>You are a verified Rental Partner.</p>
                    <Link href="/partner" className={btnPrimary}>Go to the partner dashboard</Link>
                  </>
                )}
                {partner.verification_status === "rejected" && (
                  <p>Your application was not approved.{application?.decision_reason ? ` Reason given: ${application.decision_reason}` : ""}</p>
                )}
                {partner.verification_status === "suspended" && <p>This partner account is suspended.</p>}
              </div>
            )}
          </div>
        </section>
      </div>
    </main>
  );
}
