// Original line-art "clipart" for Carrus. Monochrome strokes in currentColor
// with a single accent fill, so every drawing follows the light/dark theme and
// the user's accent color. Decorative: hidden from assistive tech.

type Props = { className?: string };
const stroke = { fill: "none", stroke: "currentColor", strokeWidth: 1.6, strokeLinecap: "round", strokeLinejoin: "round" } as const;

/** Small side-view car centered on (x, y), about 27 wide. Shared by the step drawings. */
function MiniCar({ x, y, scale = 1 }: { x: number; y: number; scale?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <path d="M-13 6 L-11 -2 Q-10 -5 -6 -5 L-3 -10 H5 L9 -5 Q12 -5 13 -2 L14 6 Z" {...stroke} fill="var(--c-card)" />
      <circle cx={-7} cy={7} r={3.2} fill="currentColor" />
      <circle cx={8} cy={7} r={3.2} fill="currentColor" />
    </g>
  );
}

/** Step 1, Search: a map with your pickup pin, cars nearby and a trip date. */
export function RoadArt({ className = "" }: Props) {
  return (
    <svg viewBox="0 0 160 120" className={className} aria-hidden>
      <rect x="12" y="10" width="136" height="100" rx="12" {...stroke} fill="var(--c-card)" />
      <path d="M12 46 H148 M12 82 H148 M52 10 V110 M108 10 V110" {...stroke} strokeLinecap="butt" strokeWidth={5} className="text-gray-200" />
      <MiniCar x={31} y={28} />
      <MiniCar x={128} y={68} />
      <MiniCar x={31} y={98} />
      <rect x="108" y="16" width="30" height="26" rx="5" {...stroke} fill="var(--c-accent-soft)" />
      <path d="M108 25 H138 M116 12 V19 M130 12 V19" {...stroke} />
      <circle cx="117" cy="32" r="1.6" fill="currentColor" />
      <circle cx="123" cy="32" r="1.6" fill="currentColor" />
      <circle cx="129" cy="32" r="1.6" fill="currentColor" />
      <path d="M80 70 L69 52 a13 13 0 1 1 22 0 Z" fill="var(--c-accent)" />
      <circle cx="80" cy="44" r="4.5" fill="var(--c-card)" />
    </svg>
  );
}

/** Step 2, Compare: three cars side by side with prices, the lowest total picked out. */
export function ReceiptArt({ className = "" }: Props) {
  const cards = [32, 80, 128];
  const prices = [3, 1, 2]; // "$$$", "$", "$$": the middle car is the lowest total
  return (
    <svg viewBox="0 0 160 120" className={className} aria-hidden>
      {cards.map((cx, i) => {
        const best = i === 1;
        return (
          <g key={cx}>
            <rect
              x={cx - 20}
              y="14"
              width="40"
              height="92"
              rx="8"
              {...stroke}
              fill="var(--c-card)"
              {...(best ? { stroke: "var(--c-accent)", strokeWidth: 2.6 } : {})}
            />
            <MiniCar x={cx} y={38} />
            <path d={`M${cx - 12} 58 H${cx + 12} M${cx - 12} 66 H${cx + 6}`} {...stroke} className="text-gray-400" />
            <rect x={cx - 14} y="78" width="28" height="16" rx="4" fill={best ? "var(--c-accent)" : "currentColor"} className={best ? undefined : "text-gray-300"} />
            <text x={cx} y="89.5" textAnchor="middle" fontSize="10" fontWeight="700" fontFamily="system-ui, sans-serif" fill={best ? "var(--c-accent-contrast)" : "currentColor"}>
              {"$".repeat(prices[i])}
            </text>
          </g>
        );
      })}
      <circle cx="98" cy="14" r="10" fill="var(--c-accent)" />
      <path d="M93 14 l3.4 3.4 l6 -7" {...stroke} stroke="var(--c-accent-contrast)" strokeWidth={2.2} />
    </svg>
  );
}

/** Step 3, Reserve: the exact car, its key, and a confirmed booking. */
export function KeyArt({ className = "" }: Props) {
  return (
    <svg viewBox="0 0 160 120" className={className} aria-hidden>
      <path d="M10 106 H150" {...stroke} className="text-gray-300" />
      <path d="M20 92 L24 78 Q26 72 34 70 L52 66 L64 52 Q66 49 70 49 H98 Q102 49 105 52 L117 67 L126 71 Q132 73 132 79 V92 Z" {...stroke} fill="var(--c-card)" />
      <path d="M54 66 L65 54 H81 V66 Z M86 66 V54 H98 L109 66 Z" {...stroke} fill="var(--c-accent-soft)" />
      <rect x="124" y="76" width="8" height="6" rx="2" fill="var(--c-accent)" />
      <circle cx="46" cy="94" r="10" fill="currentColor" />
      <circle cx="46" cy="94" r="4" fill="var(--c-card)" />
      <circle cx="108" cy="94" r="10" fill="currentColor" />
      <circle cx="108" cy="94" r="4" fill="var(--c-card)" />
      <circle cx="22" cy="26" r="8" {...stroke} fill="var(--c-card)" />
      <path d="M30 26 H58 M48 26 V33 M55 26 V32" {...stroke} />
      <rect x="92" y="8" width="56" height="36" rx="8" {...stroke} fill="var(--c-card)" />
      <path d="M92 20 H148 V16 a8 8 0 0 0 -8 -8 H100 a8 8 0 0 0 -8 8 Z" fill="var(--c-accent)" />
      <circle cx="120" cy="33" r="8" {...stroke} fill="var(--c-accent-soft)" />
      <path d="M116 33 l3 3 l6 -7" {...stroke} />
    </svg>
  );
}

/** Car under a magnifier: empty search results. */
export function EmptySearchArt({ className = "" }: Props) {
  return (
    <svg viewBox="0 0 200 120" className={className} aria-hidden>
      <path d="M10 98 H190" {...stroke} className="text-gray-300" />
      <path d="M30 92 L34 76 L60 72 L76 56 L120 56 L140 72 L162 76 L164 92 Z" {...stroke} fill="var(--c-card)" />
      <path d="M80 60 L116 60 L130 72 L70 72 Z" {...stroke} fill="var(--c-accent-soft)" />
      <circle cx="62" cy="94" r="9" fill="currentColor" />
      <circle cx="138" cy="94" r="9" fill="currentColor" />
      <circle cx="150" cy="34" r="20" {...stroke} fill="var(--c-card)" strokeWidth={2.2} />
      <path d="M164 48 L182 66" {...stroke} strokeWidth={5} />
      <path d="M143 34 h14" {...stroke} className="text-gray-400" />
    </svg>
  );
}

/** Garage door half open: partner / "list your car". */
export function GarageArt({ className = "" }: Props) {
  return (
    <svg viewBox="0 0 200 140" className={className} aria-hidden>
      <path d="M20 60 L100 16 L180 60 V130 H20 Z" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinejoin="round" />
      <rect x="44" y="64" width="112" height="66" fill="var(--c-accent-soft)" stroke="currentColor" strokeWidth={1.6} />
      <path d="M44 76 H156 M44 88 H156" stroke="currentColor" strokeWidth={1.2} opacity={0.5} />
      <path d="M58 128 L62 114 L84 110 L96 100 L128 100 L140 110 L148 114 L150 128 Z" fill="var(--c-accent)" />
      <circle cx="78" cy="128" r="6" fill="currentColor" />
      <circle cx="132" cy="128" r="6" fill="currentColor" />
    </svg>
  );
}

/** Steering wheel badge: profile / account. */
export function WheelArt({ className = "" }: Props) {
  return (
    <svg viewBox="0 0 120 120" className={className} aria-hidden>
      <circle cx="60" cy="60" r="46" {...stroke} fill="var(--c-accent-soft)" strokeWidth={2} />
      <circle cx="60" cy="60" r="34" {...stroke} className="text-gray-400" />
      <circle cx="60" cy="60" r="10" fill="var(--c-accent)" />
      <path d="M26 56 C 40 50, 50 52, 52 60 M94 56 C 80 50, 70 52, 68 60 M60 70 V94" {...stroke} strokeWidth={2.4} />
    </svg>
  );
}
