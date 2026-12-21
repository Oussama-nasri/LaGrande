// The first thing somebody new does: before any form or any rule, they pass the
// poison. Three rivals sit across the table; the K♥ glows in a fan of five. One
// tap throws it at Karim: it spins over, he takes +60 (the music starts on that
// very tap, the browser's first), and the eight games appear with this one lit.
// One verb, one obstacle, one payoff, inside ten seconds. Then the fan steps
// aside and the line says what just happened.
import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import type { Card } from "../engine/protocol";
import type { Snapshot } from "../game/controller";
import { JOURNEY } from "../game/guide";
import { play } from "../audio/sound";
import { t } from "../i18n";
import { Rich } from "../i18n/Rich";
import { cardImage } from "../table/cardArt";
import { seatNames } from "./basics";
import { Face, type Mood, type Rival } from "./faces";
import { GameSigil } from "./icons";

const FAN: Card[] = ["QS", "AC", "KH", "JD", "10S"];
const POISON = "KH";
/** Karim, across the table: the grudge, the one who will remember it. */
const TARGET: Rival = 1;
/** The game this throw belongs to, lit among the eight. */
const GAME = "kill_the_king";

type Stage = "hold" | "flying" | "hit" | "told";

/** A card's place in the fan: turned out from the middle, and lower at the edges. */
const place = (i: number) => ({ "--i": i, "--turn": `${(i - 2) * 6.5}deg`, "--lift": `${Math.abs(i - 2) * 6}px` }) as CSSProperties;

const still = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export function PoisonThrow({ snap, onThrown }: { snap: Snapshot; onThrown: () => void }) {
  const [stage, setStage] = useState<Stage>("hold");
  const names = seatNames(snap);
  const card = useRef<HTMLButtonElement>(null);
  const target = useRef<HTMLDivElement>(null);
  const fan = useRef<HTMLDivElement>(null);
  const timers = useRef<number[]>([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  const later = (fn: () => void, ms: number) => void timers.current.push(window.setTimeout(fn, ms));

  const mood = (rival: Rival): Mood => {
    if (stage === "hold") return "think";
    if (rival === TARGET) return stage === "flying" ? "think" : "mad";
    return stage === "flying" ? "think" : rival === 2 ? "smug" : "happy";
  };

  const throwIt = () => {
    if (stage !== "hold" || !card.current || !target.current) return;
    play("pass", { rate: 1.15 });
    setStage("flying");
    const from = card.current.getBoundingClientRect();
    const to = target.current.getBoundingClientRect();
    const dx = to.left + to.width / 2 - (from.left + from.width / 2);
    const dy = to.top + to.height / 2 - (from.top + from.height / 2);
    const land = () => {
      play("penalty_big");
      setStage("hit");
      later(() => {
        play("chime");
        setStage("told");
        onThrown();
      }, 1100);
    };
    if (still()) return later(land, 200);
    // Up in an arc, spinning, and small by the time it lands on him.
    const flight = card.current.animate(
      [
        { transform: "translate(0, 0) rotate(0deg) scale(1)" },
        { transform: `translate(${dx * 0.45}px, ${dy * 0.55 - 70}px) rotate(220deg) scale(0.85)`, offset: 0.55 },
        { transform: `translate(${dx}px, ${dy}px) rotate(400deg) scale(0.42)` },
      ],
      { duration: 620, easing: "cubic-bezier(.45, .05, .55, .95)", fill: "forwards" },
    );
    flight.onfinish = land;
  };

  // The fan leans toward the pointer: a table seen in depth, not a flat picture.
  const tilt = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== "mouse" || !fan.current) return;
    const r = fan.current.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5;
    const y = (e.clientY - r.top) / r.height - 0.5;
    fan.current.style.setProperty("--rx", `${(-y * 14).toFixed(1)}deg`);
    fan.current.style.setProperty("--ry", `${(x * 20).toFixed(1)}deg`);
  };
  const level = () => {
    fan.current?.style.setProperty("--rx", "0deg");
    fan.current?.style.setProperty("--ry", "0deg");
  };

  const hit = stage === "hit" || stage === "told";
  return (
    <div className={`op op-${stage}`}>
      <div className={`op-rivals${stage === "hit" ? " shake" : ""}`} dir="ltr">
        {([0, 1, 2] as Rival[]).map((rival) => (
          <div key={rival} className={`op-rival${rival === TARGET ? " target" : ""}`} ref={rival === TARGET ? target : undefined}>
            <Face who={rival} mood={mood(rival)} size={2} />
            <span className="op-name" dir="auto">{names[rival + 1]}</span>
            {rival === TARGET && hit && (
              <>
                <img className="op-stuck" src={cardImage(POISON)} alt="" draggable={false} />
                <b className="op-cost" dir="ltr">+60</b>
                {!still() && <span className="op-burst" aria-hidden>{Array.from({ length: 10 }, (_, i) => <i key={i} style={{ "--a": `${i * 36}deg` } as CSSProperties} />)}</span>}
              </>
            )}
          </div>
        ))}
      </div>

      {/* Once the poison is passed, the fan steps aside for the eight games. */}
      {stage !== "told" && <div className="op-fan" ref={fan} dir="ltr" onPointerMove={tilt} onPointerLeave={level}>
        <div className="op-sway">
          {FAN.map((c, i) =>
            c === POISON ? (
              <button key={c} ref={card} type="button" className="op-card op-poison" style={place(i)} disabled={stage !== "hold"} onClick={throwIt} aria-label={t("welcome.throw")}>
                <img src={cardImage(c)} alt="" draggable={false} />
              </button>
            ) : (
              <span key={c} className="op-card" style={place(i)} aria-hidden>
                <img src={cardImage(c)} alt="" draggable={false} />
              </span>
            ),
          )}
        </div>
      </div>}

      <p className="tagline welcome-hook" aria-live="polite" key={stage === "told" ? "told" : "hold"}>
        <Rich text={stage === "told" ? t("welcome.thrown", names[TARGET + 1]) : t("welcome.hook")} terms />
      </p>

      {stage === "told" && (
        <div className="op-games">
          <div className="op-sigils" dir="ltr">
            {JOURNEY.map((g, i) => (
              <span key={g} className={`op-sigil${g === GAME ? " lit" : ""}`} style={{ "--i": i } as CSSProperties}>
                <GameSigil id={g} size={2} />
              </span>
            ))}
          </div>
          <p className="op-more">{t("welcome.more")}</p>
        </div>
      )}
    </div>
  );
}
