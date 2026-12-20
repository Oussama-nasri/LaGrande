// The introduction, for somebody who may never have held a card. A welcome
// (ui/hello.tsx), then four parts, each standing on the one before: who plays and how you win, which card is stronger,
// who takes the cards, and which cards cost points. Each part opens with its own
// card (ui/chapters.tsx), tells something, then asks it back. The line of strength
// stays on the table afterwards.
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import type { Card } from "../engine/protocol";
import type { Controller, Snapshot } from "../game/controller";
import { strength, strongest, verdictOf } from "../game/aids";
import { SUIT_SYMBOL, TRICK_ORDER, cardLabel, rankOf, suitOf } from "../game/cards";
import { play } from "../audio/sound";
import { t } from "../i18n";
import { Words } from "../i18n/Rich";
import { chapterNumber, chapterWords } from "../i18n/chapters";
import { cardImage } from "../table/cardArt";
import { Arrow, Ranks, Tip } from "./aids";
import { BASICS, Basics, type BasicsScene } from "./basics";
import { Chapter } from "./chapters";
import { Hello } from "./hello";
import { Spark } from "./icons";
import { STORY_PARTS, Sort, Story, why } from "./order";

/** Who beats whom: one pair for each piece of the story. The King and the 10 come last. */
const DUELS: [string, string][] = [["9", "J"], ["K", "Q"], ["10", "J"], ["K", "A"], ["K", "10"]];
const SUIT = "H";

/** Two rounds: the first is won by strength, the second hides an ace of the wrong suit. */
const ROUNDS: Card[][] = [["9C", "KC", "7C", "10C"], ["8D", "AS", "JD", "7D"]];

/** The last scene: the poison is on the table, and one of your two cards takes it. */
const DANGER: { trick: Card[]; hand: Card[] } = { trick: ["9H", "KH", "JH"], hand: ["8H", "10H"] };

type Scene = "hello" | "chapter" | BasicsScene | "story" | "sort" | "order" | "round" | "danger";
const isBasics = (s: Scene): s is BasicsScene => (BASICS as readonly string[]).includes(s);

/** The four parts. No scene uses an idea that comes later. */
const CHAPTERS: Scene[][] = [
  ["table", "goal"],
  ["story", "sort", "order"],
  ["trick", "round"],
  ["mini", "master", "stakes", "danger"],
];

/** Every page in order: the welcome, which belongs to no part, then part by part.
 * The story and the tricks fill several pages each. */
const PAGES: { chapter: number; scene: Scene; part: number }[] = [{ chapter: -1, scene: "hello", part: 0 }, ...CHAPTERS.flatMap((scenes, chapter) =>
  (["chapter", ...scenes] as Scene[]).flatMap((scene) =>
    Array.from({ length: scene === "story" ? STORY_PARTS : scene === "round" ? ROUNDS.length : 1 }, (_, part) => ({ chapter, scene, part }))))];
const STORY = PAGES.findIndex((p) => p.scene === "story");
const opening = (chapter: number) => PAGES.findIndex((p) => p.chapter === chapter);

/**
 * The introduction. On a first visit it leads to the first real hand. Opened
 * again later (`onClose` given), it lies over whatever was on screen, every page
 * can be reached, and closing it changes nothing.
 */
export function Warmup({ controller, snap, onClose }: { controller: Controller; snap: Snapshot; onClose?: () => void }) {
  const last = PAGES.length - 1;
  // Whoever comes back starts at the four parts; the welcome is one page before.
  const [at, setAt] = useState(onClose ? opening(0) : 0);
  /** The furthest page seen: up to there, the player can move freely. */
  const [seen, setSeen] = useState(onClose ? last : 0);
  const { chapter, scene, part } = PAGES[at];
  const go = (to: number) => {
    setAt(to);
    setSeen((n) => Math.max(n, to));
  };
  const next = () => {
    if (at < last) go(at + 1);
    else if (onClose) onClose();
    else controller.afterWarmup();
  };
  const back = () => {
    if (at === 0) return controller.openSetup("cards");
    play("click");
    go(at - 1);
  };
  // One part at a time; skipping the last one leads to the first hand.
  const skip = () => (chapter + 1 < CHAPTERS.length ? go(opening(chapter + 1)) : controller.afterWarmup());
  const scenes = CHAPTERS[chapter] ?? [];
  // On a phone the header has room for the arrow only.
  const [word, arrow] = t("intro.next").split(" ");
  // Online, seat 0 may be somebody else: later visits use the usual rivals.
  const cast = onClose ? { ...snap, names: [] } : snap;
  return (
    <div className={`warmup${onClose ? " again" : ""}`} role={onClose ? "dialog" : undefined} aria-label={onClose ? t("intro.title") : undefined}>
      <header className="warmup-head">
        <button className={`chip${at === 0 && onClose ? " none" : ""}`} onClick={back}>{t("intro.back")}</button>
        {chapter >= 0 && <span className="warmup-part">{chapterNumber(chapter)}<span className="chip-word"> · {chapterWords()[chapter][0]}</span></span>}
        <span className="warmup-dots" aria-hidden>
          {scenes.map((s, i) => <i key={s} className={i < scenes.indexOf(scene) ? "done" : s === scene ? "now" : ""} />)}
        </span>
        <button className={`chip${at < seen ? "" : " none"}`} onClick={() => { play("click"); go(at + 1); }} aria-label={t("warm.next")}><span className="chip-word">{word} </span>{arrow}</button>
        <button className="chip warmup-out" onClick={onClose ?? skip}>{onClose ? t("intro.close") : t("warm.skip")}</button>
      </header>
      {scene === "hello" && <Hello snap={cast} onDone={next} />}
      {scene === "chapter" && <Chapter key={chapter} at={chapter} open={(i) => opening(i) <= seen} onPick={(i) => go(opening(i))} onDone={next} />}
      {isBasics(scene) && <Basics key={scene} scene={scene} snap={cast} onDone={next} />}
      {scene === "story" && <Story step={part} onDone={next} />}
      {scene === "sort" && <Sort onDone={next} onAgain={() => go(STORY)} />}
      {scene === "order" && <Order onDone={next} />}
      {scene === "round" && <Round key={part} n={part} snap={cast} onDone={next} />}
      {scene === "danger" && <Danger snap={cast} onDone={next} again={onClose && { onClose, onPlay: snap.screen === "game" || snap.screen === "lesson" ? undefined : () => { onClose(); void controller.startGuide(); } }} />}
    </div>
  );
}

function PlayCard({ card, className = "", onClick, children }: { card: Card; className?: string; onClick?: () => void; children?: ReactNode }) {
  return (
    <button className={`w-card ${className}`} disabled={!onClick} onClick={onClick} aria-label={cardLabel(card)}>
      <img src={cardImage(card)} alt="" draggable={false} />
      {children}
    </button>
  );
}

/** Waits, unless the scene is left first. */
function useLater() {
  const timers = useRef<number[]>([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  return (fn: () => void, ms: number) => void timers.current.push(window.setTimeout(fn, ms));
}

/** Tap the stronger of two cards. A missed pair comes back until it is right. */
function Order({ onDone }: { onDone: () => void }) {
  const later = useLater();
  const [left, setLeft] = useState(DUELS);
  const [tries, setTries] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const done = left.length === 0;
  const duel = left[0] ?? DUELS[0];
  const [winner, loser] = strength(duel[0] + SUIT) > strength(duel[1] + SUIT) ? duel : [duel[1], duel[0]];
  const right = picked === winner;

  const pick = (rank: string) => {
    if (picked) return;
    const ok = rank === winner;
    setPicked(rank);
    play(ok ? "chime" : "penalty");
    later(() => {
      setPicked(null);
      setTries((n) => n + 1);
      // Sides swapped, so it is the cards that have to be remembered.
      setLeft(ok ? left.slice(1) : [...left.slice(1), [duel[1], duel[0]]]);
      if (ok && left.length === 1) play("win");
    }, ok ? 1200 : 3400);
  };

  const text = done
    ? t("warm.orderDone")
    : !picked
      ? tries === 0 ? t("warm.order") : t("warm.orderNext")
      : right ? t("warm.beats", cardLabel(winner + SUIT), cardLabel(loser + SUIT)) : why(winner, loser);

  return (
    <section className="w-scene">
      <h1 className={`w-say${picked ? (right ? " good" : " bad") : ""}`} key={text} aria-live="polite"><span><Words text={text} wordsOnly /></span></h1>
      {!done ? (
        <div className="w-duel" dir="ltr" key={tries}>
          {duel.map((r, k) => (
            <PlayCard key={r} card={r + SUIT} onClick={picked ? undefined : () => pick(r)} className={picked ? (r === winner ? "wins" : "loses") : `enter-${k}`} />
          ))}
          <span className="w-vs" aria-hidden>{t("warm.vs")}</span>
        </div>
      ) : (
        <div className="w-finish">
          <div className="w-stairs" dir="ltr" aria-hidden>
            {TRICK_ORDER.map((r, k) => (
              <img key={r} src={cardImage(r + SUIT)} alt="" draggable={false} className={r === "10" ? "odd" : ""} style={{ "--k": k } as CSSProperties} />
            ))}
          </div>
          <div className="strength-ends w-ends" dir="ltr"><span>{t("line.weak")}</span><span>{t("line.strong")}</span></div>
          <p className="w-note"><Spark size={10} /> {t("warm.orderKeep")} <Spark size={10} /></p>
          <button className="btn primary big" autoFocus onClick={() => { play("click"); onDone(); }}>{t("warm.next")}</button>
        </div>
      )}
      {!done && (
        <div className="w-line">
          {picked && !right ? (
            <>
              <Ranks suit={SUIT} best={winner} table={[loser]} />
              <div className="strength-ends" dir="ltr"><span>{t("line.weak")}</span><span>{t("line.strong")}</span></div>
            </>
          ) : (
            <p className="w-pips" aria-hidden>{DUELS.map((d, k) => <i key={d.join()} className={k < DUELS.length - left.length + (right ? 1 : 0) ? "done" : ""} />)}</p>
          )}
        </div>
      )}
    </section>
  );
}

/** Four players, one card each: who takes them? */
function Round({ n, snap, onDone }: { n: number; snap: Snapshot; onDone: () => void }) {
  const [dealt, setDealt] = useState(0);
  const [picked, setPicked] = useState<Card | null>(null);
  const cards = ROUNDS[n];
  const names = snap.names.length === 4 ? snap.names : [t("you"), t("bot.0"), t("bot.1"), t("bot.2")];
  const best = strongest(cards.map((card) => ({ card })))!.card;
  const suit = suitOf(cards[0]);
  const right = picked === best;

  useEffect(() => {
    if (dealt >= 4) return;
    const id = setTimeout(() => {
      play("play", { rate: 1 + dealt * 0.07 });
      setDealt((d) => d + 1);
    }, dealt ? 420 : 900);
    return () => clearTimeout(id);
  }, [dealt]);

  const pick = (card: Card) => {
    if (picked) return;
    setPicked(card);
    play(card === best ? "chime" : "penalty");
  };
  const go = () => {
    play("click");
    onDone();
  };

  const wrongSuit = cards.find((c) => suitOf(c) !== suit);
  const text = !picked
    ? dealt < 4 ? t(n ? "warm.roundAgain" : "warm.round") : t("warm.who")
    : wrongSuit
      ? t("warm.onlySuit", SUIT_SYMBOL[suit], cardLabel(wrongSuit))
      : t("warm.takes", cardLabel(best), right);

  return (
    <section className="w-scene">
      <h1 className={`w-say${picked ? (right ? " good" : " bad") : ""}`} key={text} aria-live="polite"><span><Words text={text} wordsOnly /></span></h1>
      <div className="w-round">
        {cards.map((c, i) => (
          <div className={`w-seat${i < dealt ? " in" : ""}`} key={c}>
            <span className="w-name">{names[(i + 1) % 4]}</span>
            <PlayCard card={c} onClick={picked || dealt < 4 ? undefined : () => pick(c)} className={picked ? (c === best ? "wins" : suitOf(c) !== suit ? "void" : "loses") : ""} />
            {i === 0 && <span className="w-first">{t("warm.first")}</span>}
          </div>
        ))}
      </div>
      <div className="w-line">
        {picked && (
          <>
            <Ranks suit={suit} table={cards.filter((c) => suitOf(c) === suit).map(rankOf)} best={rankOf(best)} />
            <div className="strength-ends" dir="ltr"><span>{t("line.weak")}</span><span>{t("line.strong")}</span></div>
          </>
        )}
      </div>
      <div className="w-finish">
        {picked && <button className="btn primary big" autoFocus onClick={go}>{t("warm.next")}</button>}
      </div>
    </section>
  );
}

/** The same arrows as on the real table, and one card that bites. */
function Danger({ snap, onDone, again }: { snap: Snapshot; onDone: () => void; again?: { onClose: () => void; onPlay?: () => void } }) {
  const later = useLater();
  const [played, setPlayed] = useState<Card | null>(null);
  const names = snap.names.length === 4 ? snap.names : [t("you"), t("bot.0"), t("bot.1"), t("bot.2")];
  const trick = DANGER.trick.map((card) => ({ card }));
  const safe = played !== null && verdictOf(played, trick, DANGER.hand) === "under";
  const pick = (card: Card) => {
    if (played) return;
    setPlayed(card);
    const ok = verdictOf(card, trick, DANGER.hand) === "under";
    play(ok ? "win" : "penalty_big");
    if (!ok) later(() => setPlayed(null), 3200);
  };
  const text = !played ? t("warm.danger") : safe ? t("warm.dangerSafe", names[2]) : t("warm.dangerHit");
  const all = played ? [...DANGER.trick, played] : DANGER.trick;
  const best = strongest(all.map((card) => ({ card })))!.card;
  return (
    <section className="w-scene">
      <h1 className={`w-say${played ? (safe ? " good" : " bad") : ""}`} key={text} aria-live="polite"><span><Words text={text} /></span></h1>
      <div className="w-round danger">
        {DANGER.trick.map((c, i) => (
          <div className="w-seat in" key={c}>
            <span className="w-name">{names[i + 1]}</span>
            <PlayCard card={c} className={c === best ? "best" : ""}>
              {c === "KH" && <span className="w-cost">60</span>}
            </PlayCard>
          </div>
        ))}
        <div className="w-seat in" key="you">
          <span className="w-name you">{names[0]}</span>
          {played ? <PlayCard card={played} className={played === best ? "best" : ""} /> : <span className="w-slot">?</span>}
        </div>
      </div>
      <div className="w-hand">
        {safe && again ? (
          <div className="w-end">
            <button className="btn primary big" autoFocus onClick={() => { play("click"); again.onClose(); }}>{t("intro.done")}</button>
            {again.onPlay && <button className="btn" onClick={again.onPlay}>{t("warm.real")}</button>}
          </div>
        ) : safe ? (
          <button className="btn primary big" autoFocus onClick={() => { play("click"); onDone(); }}>{t("warm.real")}</button>
        ) : (
          DANGER.hand.map((c) => (
            <PlayCard key={c} card={c} className={played === c ? "gone" : ""} onClick={played ? undefined : () => pick(c)}>
              <span className={`w-arrow ${verdictOf(c, trick, DANGER.hand) === "under" ? "down" : "up"}`}><Arrow up={verdictOf(c, trick, DANGER.hand) !== "under"} size={3} /></span>
            </PlayCard>
          ))
        )}
      </div>
      <p className="w-legend"><Tip text={t("warm.legend")} /></p>
    </section>
  );
}
