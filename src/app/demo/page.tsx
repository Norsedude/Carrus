import type { Metadata } from "next";
import Link from "next/link";
import { Building2, LogIn, UserRound } from "lucide-react";
import { signInAsDemoAction } from "@/app/actions/demo";
import { GarageArt } from "@/components/illustrations";
import { Notice, PageShell, btnPrimary, cardCls } from "@/components/ui";
import { DEMO_ACCOUNTS, demoAccountsEnabled, demoPassword } from "@/server/demo-accounts";

export const metadata: Metadata = { title: "Demo accounts" };

const ERRORS: Record<string, string> = {
  setup: "The demo account could not be set up. Check that the database migrations are applied.",
  signin: "Signing in failed. Try again in a moment.",
  busy: "Too many demo sign-ins. Wait a few minutes.",
};

const ROLES = [
  { role: "partner" as const, icon: Building2, title: "Partner (host)", body: "Manage the Carrus Demo Fleet: three listed cars, one in request-to-book mode. Approve requests, mark cars ready, upload photos, cancel reservations." },
  { role: "customer" as const, icon: UserRound, title: "Customer", body: "Search, compare, book (simulated payment), plan a trip with fuel costs, cancel, and do the pickup check." },
];

export default async function DemoAccountsPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  const enabled = demoAccountsEnabled();
  const password = enabled ? demoPassword() : "";
  return (
    <PageShell title="Demo accounts" eyebrow="For class demos" intro="Shared logins for trying Carrus as a host or a renter. Payments are simulated and no real cars are rented.">
      {!enabled ? (
        <Notice tone="info" title="Demo accounts are turned off on this site">
          An administrator can turn them on by setting <code className="font-mono">DEMO_ACCOUNTS=true</code> in the hosting settings and redeploying.
        </Notice>
      ) : (
        <div className="space-y-6">
          {error && ERRORS[error] && <Notice tone="error">{ERRORS[error]}</Notice>}
          <ul className="grid gap-5 md:grid-cols-2">
            {ROLES.map(({ role, icon: Icon, title, body }) => (
              <li key={role} className={`${cardCls} flex flex-col p-6`} data-testid={`demo-${role}`}>
                <span className="flex size-12 items-center justify-center rounded-xl bg-accent-soft text-accent"><Icon className="size-6" aria-hidden /></span>
                <h2 className="mt-4 text-2xl">{title}</h2>
                <p className="mt-2 text-sm text-gray-600">{body}</p>
                <dl className="mt-5 space-y-2 rounded-xl bg-gray-50 p-4 font-mono text-sm">
                  <div className="flex flex-wrap justify-between gap-2"><dt className="text-gray-500">Email</dt><dd className="select-all text-gray-900">{DEMO_ACCOUNTS[role].email}</dd></div>
                  <div className="flex flex-wrap justify-between gap-2"><dt className="text-gray-500">Password</dt><dd className="select-all text-gray-900" data-testid="demo-password">{password}</dd></div>
                </dl>
                <form action={signInAsDemoAction} className="mt-5">
                  <input type="hidden" name="role" value={role} />
                  <button type="submit" className={`${btnPrimary} w-full`}><LogIn className="size-4" aria-hidden /> Sign in as {role}</button>
                </form>
              </li>
            ))}
          </ul>
          <div className={`${cardCls} flex flex-wrap items-center gap-6 p-6`}>
            <GarageArt className="h-24 w-32 text-gray-900" />
            <p className="max-w-xl text-sm text-gray-600">
              These accounts are shared, so anything you change is visible to the next person. Admin access is not offered here.
              {" "}<Link href="/login" className="font-medium text-gray-900 underline underline-offset-4">Use your own account instead</Link>.
            </p>
          </div>
        </div>
      )}
    </PageShell>
  );
}
