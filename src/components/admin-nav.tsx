"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export type AdminTab = { href: string; label: string; count?: number };

/** Section tabs across every admin page; counts flag queues that need someone. */
export function AdminNav({ tabs }: { tabs: AdminTab[] }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Administration" className="border-b hairline bg-surface">
      <ul className="mx-auto flex max-w-[2400px] gap-1 overflow-x-auto px-4 sm:px-6 lg:px-8">
        {tabs.map((t) => {
          const active = t.href === "/admin" ? pathname === "/admin" : pathname === t.href || pathname.startsWith(`${t.href}/`);
          return (
            <li key={t.href} className="shrink-0">
              <Link
                href={t.href}
                aria-current={active ? "page" : undefined}
                className={`relative inline-flex items-center gap-2 px-3 py-3.5 text-[0.9rem] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-accent ${
                  active ? "text-gray-900 after:absolute after:inset-x-3 after:bottom-0 after:h-0.5 after:rounded-full after:bg-accent" : "text-gray-600 hover:text-gray-900"
                }`}
              >
                {t.label}
                {t.count ? (
                  <span className="inline-flex min-w-5 justify-center rounded-full bg-accent px-1.5 text-[0.7rem] font-bold leading-5 text-accent-contrast">
                    {t.count > 99 ? "99+" : t.count}
                    <span className="sr-only"> waiting</span>
                  </span>
                ) : null}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
