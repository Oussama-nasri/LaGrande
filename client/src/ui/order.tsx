// The order of the cards, told as a story on a staircase and then asked back.
// The numbers, a family of three, the 10 that jumps over them, and the ace.
import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { TRICK_ORDER, cardLabel } from "../game/cards";
import { play } from "../audio/sound";
import { orderWords } from "../i18n/order";
import { cardImage } from "../table/cardArt";
import { Frame } from "./basics";

const SUIT = "H";
const FAMILY = ["J", "Q", "K"];
/** How many stairs are filled after each step of the story. */
const SHOWN = [3, 6, 7, 8];
export const STORY_PARTS = SHOWN.length;
/** When the 10 lands on each head and on its own stair, in ms; see `o-jump` in the styles. */
const LANDINGS = [1080, 1500, 1920, 2400];
/** The cards to sort, well mixed: no two neighbours are already in order. */
const MIXED = ["K", "8", "A", "J", "10", "7", "Q", "9"];

/** The piece of the story that says why `winner` stands above `loser`. */
export function why(winner: string, loser: string): string {
  const w = orderWords().why;
  if (winner === "A") return w.ace;
  if (winner === "10") return w.ten;
  if (!FAMILY.includes(winner)) return w.numbers;
  return FAMILY.includes(loser) ? w.family : w.above;
}

/** Each court card's own light, as the opening story shows them (ui/story.tsx). */
const LIGHT: Record<string, string> = { J: "comet", Q: "moon", K: "sun", A: "planet" };

/** Eight stairs, weakest to strongest, with the first `count` cards standing on them. */
function Stairs({ count, className = "", children }: { count: number; className?: string; children?: ReactNode }) {
  const w = orderWords();
  const names: Record<string, string> = { J: w.son, Q: w.mother, K: w.father };
  return (
    <div className={`o-stairs ${className}`} dir="ltr">
      {TRICK_ORDER.map((r, k) => {
        const filled = k < count;
        return (
          <div key={r} className={`o-col${filled ? ` in r${r} ${k < 3 ? "numbers" : k < 6 ? "family" : "top"}` : ""}`} style={{ "--k": k } as CSSProperties}>
            {filled ? (
              <span className={`o-card ${LIGHT[r] ?? ""}`}>
                <img src={cardImage(r + SUIT)} alt={cardLabel(r + SUIT)} draggable={false} />
              </span>
            ) : <i className="o-slot" aria-hidden />}
            <span className="o-step" dir="auto">{filled ? names[r] : ""}</span>
          </div>
        );
      })}
      {children}
    </div>
  );
}

/** The story, four taps long; the stairs stay while the steps change. */
export function Story({ step, onDone }: { step: number; onDone: () => void }) {
  const [word, say, note] = orderWords().steps[step];
  useEffect(() => {
    const at = (ms: number, fn: () => void) => window.setTimeout(fn, ms);
    const timers = step < 2
      ? [0, 1, 2].map((i) => at(250 + i * 170, () => play("play", { rate: 0.9 + (step * 3 + i) * 0.07 })))
      : step === 2
        ? LANDINGS.map((ms, i) => at(ms, () => play(i < 3 ? "play" : "chime", { rate: 1 + i * 0.12 })))
        : [at(350, () => play("win"))];
    return () => timers.forEach(clearTimeout);
  }, [step]);
  return (
    <Frame word={word} say={say} note={note} onNext={onDone}>
      <Stairs count={SHOWN[step]} className={`story s${step}`} />
    </Frame>
  );
}

/** Now without help: tap the cards in order. A mistake gets a hint, two show the card. */
export function Sort({ onDone, onAgain }: { onDone: () => void; onAgain: () => void }) {
  const w = orderWords();
  const [count, setCount] = useState(0);
  const [misses, setMisses] = useState(0);
  /** The last wrong tap, and how many there were for this stair. */
  const [wrong, setWrong] = useState<{ rank: string; times: number } | null>(null);
  const wanted = TRICK_ORDER[count];
  const done = count >= TRICK_ORDER.length;

  const tap = (rank: string) => {
    if (rank === wanted) {
      play("play", { rate: 0.9 + count * 0.07 });
      if (count + 1 === TRICK_ORDER.length) play("win");
      setCount(count + 1);
      setWrong(null);
    } else {
      play("penalty");
      setMisses(misses + 1);
      setWrong({ rank, times: (wrong?.times ?? 0) + 1 });
    }
  };

  const say = done ? (misses ? w.sorted : w.perfect) : wrong ? why(wrong.rank, wanted) : w.sort;
  return (
    <Frame word={w.sortTitle} say={say} tone={done ? "good" : wrong ? "bad" : ""} note={done ? w.steps[3][2] : undefined} onNext={done ? onDone : undefined}
      other={done ? undefined : { label: w.again, onClick: onAgain }}>
      <div className="o-sort">
        <Stairs count={count} className={done ? "full" : ""} />
        {!done && (
          <div className="o-tray" dir="ltr">
            {MIXED.map((r) => (
              <button
                // A new key plays the shake again on a second wrong tap.
                key={wrong?.rank === r ? `${r}-${wrong.times}` : r}
                className={`w-card${TRICK_ORDER.indexOf(r) < count ? " gone" : ""}${wrong?.rank === r ? " no" : ""}${wrong && wrong.times > 1 && r === wanted ? " best" : ""}`}
                disabled={TRICK_ORDER.indexOf(r) < count}
                onClick={() => tap(r)}
                aria-label={cardLabel(r + SUIT)}
              >
                <img src={cardImage(r + SUIT)} alt="" draggable={false} />
              </button>
            ))}
          </div>
        )}
      </div>
    </Frame>
  );
}
