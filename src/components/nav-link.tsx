"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

/** Header link that marks itself active for its section. */
export function NavLink({
  href,
  match,
  className,
  activeClassName,
  children,
}: {
  href: string;
  /** Path prefixes that count as this section. */
  match: string[];
  className: string;
  activeClassName: string;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const active = match.some((m) => (m === "/" ? pathname === "/" : pathname === m || pathname.startsWith(`${m}/`)));
  // Clicking a link to the page you're already on doesn't move the page, so take the user back to the top.
  const onClick = () => {
    if (pathname !== href) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" });
  };
  return (
    <Link href={href} onClick={onClick} className={`${className} ${active ? activeClassName : ""}`} aria-current={active ? "page" : undefined}>
      {children}
    </Link>
  );
}
