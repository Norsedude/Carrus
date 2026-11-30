"use client";

import { useEffect, useRef, useState } from "react";

// Rolling strip of the rental companies and marketplaces Carrus is designed
// to search (from the team's presentation and mockup). They are shown as
// plain wordmarks, not official logo artwork, and none is connected yet:
// every bookable vehicle today comes from Carrus Rental Partners. The note
// under the strip says so. Pauses itself when scrolled out of view; static when
// reduced motion is preferred.
const SOURCES: { name: string; className: string }[] = [
  { name: "Budget", className: "font-bold" },
  { name: "enterprise", className: "font-bold lowercase" },
  { name: "Hertz", className: "font-extrabold italic" },
  { name: "AVIS", className: "font-extrabold tracking-wide" },
  { name: "TURO", className: "font-extrabold tracking-widest" },
  { name: "zipcar", className: "font-bold lowercase" },
  { name: "KAYAK", className: "font-extrabold tracking-wide" },
  { name: "Expedia", className: "font-bold" },
  { name: "priceline", className: "font-bold lowercase" },
];

export function SourcesMarquee({ connectedSources = [] }: { connectedSources?: string[] }) {
  // Scrolls only while on screen; off screen it holds still and costs nothing.
  const strip = useRef<HTMLDivElement>(null);
  const [onScreen, setOnScreen] = useState(true);
  useEffect(() => {
    const el = strip.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([entry]) => setOnScreen(entry.isIntersecting));
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <section aria-labelledby="sources-heading">
      <h2 id="sources-heading" className="text-sm font-medium text-gray-500">
        Built to search them all
      </h2>
      <div ref={strip} className={`mt-5 overflow-hidden ${onScreen ? "" : "marquee-paused"}`}>
        <ul className="marquee-track flex w-max items-center gap-20 pr-20" aria-label="Rental sources Carrus is designed to search">
          {[...SOURCES, ...SOURCES].map((s, i) => (
            <li
              key={`${s.name}-${i}`}
              aria-hidden={i >= SOURCES.length}
              className={`whitespace-nowrap text-[1.6rem] text-gray-300 transition-colors duration-500 hover:text-gray-700 [font-family:ui-sans-serif,system-ui,Helvetica,Arial,sans-serif] ${s.className}`}
            >
              {s.name}
            </li>
          ))}
        </ul>
      </div>
      <p className="mt-4 text-xs text-gray-500">
        {connectedSources.length > 0 ? `Connected: ${connectedSources.join(", ")}.` : "Planned sources. Not affiliated or connected yet."}
      </p>
    </section>
  );
}
