// Engraved sigils for the eight games, drawn as thin gold line art so they
// match the astrolabe plates on the cards.
import type { ReactNode } from "react";
import type { Contract } from "../engine/protocol";

const S = { fill: "none", stroke: "currentColor", strokeWidth: 1.4, strokeLinecap: "round", strokeLinejoin: "round" } as const;

function Frame({ children }: { children: ReactNode }) {
  return (
    <svg viewBox="0 0 64 64" className="sigil" aria-hidden>
      <circle cx="32" cy="32" r="29" {...S} strokeWidth={0.8} opacity={0.55} />
      <circle cx="32" cy="32" r="26" {...S} strokeWidth={0.5} strokeDasharray="1 3" opacity={0.6} />
      {children}
    </svg>
  );
}

const Diamond = ({ x, y, s, fill }: { x: number; y: number; s: number; fill?: boolean }) => (
  <path d={`M${x} ${y - s}L${x + s * 0.72} ${y}L${x} ${y + s}L${x - s * 0.72} ${y}Z`} {...S} fill={fill ? "currentColor" : "none"} fillOpacity={0.18} />
);

const Star = ({ x, y, r }: { x: number; y: number; r: number }) => (
  <path
    d={`M${x} ${y - r}Q${x + r * 0.18} ${y - r * 0.18} ${x + r} ${y}Q${x + r * 0.18} ${y + r * 0.18} ${x} ${y + r}Q${x - r * 0.18} ${y + r * 0.18} ${x - r} ${y}Q${x - r * 0.18} ${y - r * 0.18} ${x} ${y - r}Z`}
    fill="currentColor"
    stroke="none"
  />
);

export function GameSigil({ id }: { id: Contract }) {
  switch (id) {
    case "diamond_rush":
      // A rain of diamonds, like a meteor shower.
      return (
        <Frame>
          <Diamond x={32} y={34} s={12} fill />
          <Diamond x={19} y={21} s={5} />
          <Diamond x={45} y={20} s={4} />
          <Diamond x={46} y={44} s={3.5} />
          <path d="M14 12l5 5M42 10l4 5M50 36l3 4" {...S} strokeWidth={0.8} opacity={0.7} />
        </Frame>
      );
    case "kill_the_king":
      // The sun-king, crowned, with a single heart at its core.
      return (
        <Frame>
          <circle cx="32" cy="35" r="9" {...S} />
          {Array.from({ length: 12 }, (_, i) => {
            const a = (i / 12) * Math.PI * 2;
            return <path key={i} d={`M${32 + Math.cos(a) * 12} ${35 + Math.sin(a) * 12}L${32 + Math.cos(a) * (i % 2 ? 15 : 17)} ${35 + Math.sin(a) * (i % 2 ? 15 : 17)}`} {...S} strokeWidth={1} />;
          })}
          <path d="M24 17l3 4 5-6 5 6 3-4-1 6H25z" {...S} />
          <path d="M32 40c-4-3-6-5-6-7a3 3 0 0 1 6-1 3 3 0 0 1 6 1c0 2-2 4-6 7z" fill="currentColor" stroke="none" opacity={0.9} />
        </Frame>
      );
    case "cursed_eight":
      // The eight as two orbits, a club at the crossing.
      return (
        <Frame>
          <ellipse cx="32" cy="22" rx="9" ry="8" {...S} />
          <ellipse cx="32" cy="41" rx="11" ry="10" {...S} />
          <circle cx="32" cy="30.5" r="2.5" fill="currentColor" stroke="none" />
          <circle cx="23" cy="22" r="1.3" fill="currentColor" stroke="none" />
          <circle cx="43" cy="41" r="1.3" fill="currentColor" stroke="none" />
          <path d="M14 50l36-36" {...S} strokeWidth={0.7} strokeDasharray="2 3" opacity={0.6} />
        </Frame>
      );
    case "last_call":
      // An hourglass with the final grain falling.
      return (
        <Frame>
          <path d="M22 14h20M22 50h20M24 14c0 10 16 12 16 18s-16 8-16 18M40 14c0 10-16 12-16 18s16 8 16 18" {...S} />
          <path d="M28 46l4-3 4 3z" fill="currentColor" stroke="none" opacity={0.7} />
          <circle cx="32" cy="37" r="1.4" fill="currentColor" stroke="none" />
          <text x="49" y="20" className="sigil-num">8</text>
        </Frame>
      );
    case "ladies_night":
      // The crescent moon, four stars for the four queens.
      return (
        <Frame>
          <path d="M38 16a16 16 0 1 0 0 32a13 13 0 1 1 0-32z" {...S} fill="currentColor" fillOpacity={0.12} />
          <Star x={42} y={22} r={3} />
          <Star x={47} y={31} r={2.4} />
          <Star x={44} y={40} r={2.8} />
          <Star x={38} y={46} r={2} />
        </Frame>
      );
    case "greedy_hands":
      // Tricks as stacked orbits: five points each.
      return (
        <Frame>
          {[0, 1, 2, 3].map((i) => (
            <rect key={i} x={20 + i * 2.5} y={20 + i * 2.5} width="18" height="24" rx="2" {...S} transform={`rotate(${-14 + i * 9} 32 32)`} fill="#0b1233" />
          ))}
          <text x="32" y="38" textAnchor="middle" className="sigil-num big">5</text>
        </Frame>
      );
    case "la_grande":
      // The great star: every rule at once.
      return (
        <Frame>
          <Star x={32} y={32} r={17} />
          <path d="M32 6v6M32 52v6M6 32h6M52 32h6M14 14l4 4M46 46l4 4M14 50l4-4M46 18l4-4" {...S} strokeWidth={1} />
          <circle cx="32" cy="32" r="21" {...S} strokeWidth={0.7} />
        </Frame>
      );
    case "jacks_ladder":
      // Four rows growing from the jacks, as a meridian ladder.
      return (
        <Frame>
          {[0, 1, 2, 3].map((r) => (
            <g key={r}>
              <path d={`M14 ${20 + r * 8}H50`} {...S} strokeWidth={0.7} opacity={0.6} />
              <rect x="29" y={17 + r * 8} width="6" height="6" rx="1" {...S} fill="currentColor" fillOpacity={0.25} />
              {[-2, -1, 1, 2, 3].map((k) => (
                <circle key={k} cx={32 + k * 6} cy={20 + r * 8} r={1} fill="currentColor" stroke="none" opacity={1 - Math.abs(k) * 0.2} />
              ))}
            </g>
          ))}
        </Frame>
      );
  }
}

/** A tiny eight-pointed star used as an ornament. */
export const Spark = ({ size = 10 }: { size?: number }) => (
  <svg viewBox="-10 -10 20 20" width={size} height={size} className="spark" aria-hidden>
    <Star x={0} y={0} r={9} />
  </svg>
);
