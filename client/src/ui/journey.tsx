// The end of the introduction: the eight games, one page each, in the order
// that teaches best. Each page brings one new idea, asked as a small puzzle on
// the same little table: go under, throw a card away, unload while safe, beware
// the 10, play first, think ahead, all at once, and a game with no tricks at
// all. Solved, it leads to a full deal of that game (game/guide.ts).
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { Card, Contract } from "../engine/protocol";
import type { Snapshot } from "../game/controller";
import { cardCost, strongest, verdictOf } from "../game/aids";
import { LADDER_ORDER, cardLabel, rankOf, suitOf } from "../game/cards";
import { play } from "../audio/sound";
import { gameName, t } from "../i18n";
import { basicsWords } from "../i18n/basics";
import { journeyWords, poisonWords, trialWords } from "../i18n/journey";
import { Rich } from "../i18n/Rich";
import { cardImage } from "../table/cardArt";
import { Arrow, Tip } from "./aids";
import { Frame, PUNISH, REWARD, seatNames, signed, useSteps } from "./basics";
import { GameSigil } from "./icons";

type Page =
  /** Three cards are down; play the fourth. `hurts`: the wrong card costs points. */
  | { game: Contract; kind: "trick"; trick: Card[]; hand: Card[]; right: Card; hurts?: boolean }
  /** You play first; the others follow, with what they would play after each card. */
  | { game: Contract; kind: "lead"; hand: Card[]; right: Card; follow: Record<Card, Card[]> }
  /** Everything La Grande punishes, added up. */
  | { game: Contract; kind: "sum" }
  /** Rows of Jack's Ladder; one card in the hand fits. */
  | { game: Contract; kind: "ladder"; rows: Card[][]; hand: Card[]; right: Card };

/** From the easiest to the trickiest. */
export const GAMES: Page[] = [
  { game: "greedy_hands", kind: "trick", trick: ["9S", "KS", "JS"], hand: ["AS", "8S"], right: "8S", hurts: true },
  { game: "diamond_rush", kind: "trick", trick: ["9C", "JC", "AC"], hand: ["KD", "7S"], right: "KD" },
  { game: "ladies_night", kind: "trick", trick: ["AH", "8H", "9H"], hand: ["QH", "7H"], right: "QH" },
  { game: "kill_the_king", kind: "trick", trick: ["9H", "KH", "JH"], hand: ["8H", "10H"], right: "8H", hurts: true },
  { game: "cursed_eight", kind: "lead", hand: ["8C", "AH"], right: "8C", follow: { "8C": ["9C", "KC", "7C"], AH: ["8H", "JH", "9H"] } },
  { game: "last_call", kind: "trick", trick: ["9S", "QS", "JS"], hand: ["AS", "7S"], right: "AS", hurts: true },
  { game: "la_grande", kind: "sum" },
  { game: "jacks_ladder", kind: "ladder", rows: [["10S", "JS", "QS"], ["JH"]], hand: ["KS", "8H", "7C"], right: "KS" },
];

/** What La Grande adds up: each punishment, times how many of it a deal holds. */
const GRANDE: [Contract, number][] = [["diamond_rush", 8], ["kill_the_king", 1], ["cursed_eight", 1], ["last_call", 1], ["ladies_night", 4], ["greedy_hands", 8]];

/** The poison cards of the games that punish cards, and, where only one card of
 * its kind is poison, the ones that look like it but are safe. */
const POISON: Partial<Record<Contract, { bad: Card[]; safe: Card[] }>> = {
  diamond_rush: { bad: ["7D", "8D", "9D", "JD", "QD", "KD", "10D", "AD"], safe: [] },
  ladies_night: { bad: ["QS", "QH", "QD", "QC"], safe: [] },
  kill_the_king: { bad: ["KH"], safe: ["KS", "KD", "KC"] },
  cursed_eight: { bad: ["8C"], safe: ["8S", "8H", "8D"] },
};

/** Waits, unless the page is left first. */
function useLater() {
  const timers = useRef<number[]>([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  return (fn: () => void, ms: number) => void timers.current.push(window.setTimeout(fn, ms));
}

/** The way on from a solved page: a full deal of the game, or straight on. */
interface End {
  onPlay?: () => void;
  /** The last page's way on, past the deal. */
  skipLabel?: string;
}

/** One game's page. */
export function GamePage({ n, snap, onDone, ...end }: { n: number; snap: Snapshot; onDone: () => void } & End) {
  const page = GAMES[n];
  const Scene = page.kind === "sum" ? SumPage : page.kind === "ladder" ? LadderPage : TrickPage;
  return <Scene page={page} snap={snap} onDone={onDone} end={end} />;
}

type Props = { page: Page; snap: Snapshot; onDone: () => void; end: End };

/** The page's frame: the game's name, its price, and once solved, a full deal of it. */
function GameFrame({ page, say, tone, solved, onDone, end, children }: { page: Page; say: string; tone?: string; solved: boolean; onDone: () => void; end: End; children: ReactNode }) {
  const w = journeyWords()[page.game];
  const trial = trialWords();
  const skip = end.skipLabel ?? trial.skip;
  const play = solved && end.onPlay;
  return (
    <Frame word={gameName(page.game)} say={say} tone={tone} note={solved ? w.note : ""} onNext={!solved ? undefined : play ? end.onPlay : onDone} nextLabel={play ? trial.play : skip} other={play ? { label: skip, onClick: onDone } : undefined} className="j-scene">
      <Price game={page.game} cards />
      {children}
    </Frame>
  );
}

/** What the game punishes, or what it pays, beside its sign. With `cards`, the
 * games that punish cards show them: the poison, and the look-alikes that are safe. */
export function Price({ game, cards }: { game: Contract; cards?: boolean }) {
  const { punish, pays } = basicsWords().stakes;
  const add = PUNISH[game];
  const off = REWARD[game];
  const poison = cards ? POISON[game] : undefined;
  if (poison) {
    const many = poison.bad.length > 4;
    return (
      <div className="j-price j-poison">
        <GameSigil id={game} size={2} />
        <span className="j-cards" dir="ltr">
          <span className={`j-bad${many ? " many" : ""}`}>
            {poison.bad.map((c) => <img key={c} src={cardImage(c)} alt={cardLabel(c)} draggable={false} />)}
          </span>
          {poison.safe.length > 0 && (
            <span className="j-safe">
              {poison.safe.map((c) => <img key={c} src={cardImage(c)} alt={cardLabel(c)} draggable={false} />)}
            </span>
          )}
        </span>
        <span className="j-poison-say"><Rich text={poisonWords()[game]!} terms /></span>
      </div>
    );
  }
  return (
    <p className="j-price">
      <GameSigil id={game} size={2} />
      {add ? (
        <span className="bad"><b dir="ltr">{signed(add)}</b> {punish[game]}</span>
      ) : off && game === "jacks_ladder" ? (
        <span className="good"><b dir="ltr">{signed(off)}</b> {pays[game]}</span>
      ) : (
        <span>{punish[game]}</span>
      )}
    </p>
  );
}

function PlayCard({ card, className = "", cost = 0, onClick, children }: { card: Card; className?: string; cost?: number; onClick?: () => void; children?: ReactNode }) {
  return (
    <button className={`w-card ${className}`} disabled={!onClick} onClick={onClick} aria-label={cardLabel(card)}>
      <img src={cardImage(card)} alt="" draggable={false} />
      {cost > 0 && <span className="w-cost">{cost}</span>}
      {children}
    </button>
  );
}

/** A trick with your card missing; or, in the Cursed Eight, an empty table that you open. */
function TrickPage({ page, snap, onDone, end }: Props) {
  const later = useLater();
  const w = journeyWords()[page.game];
  const names = seatNames(snap);
  const lead = page.kind === "lead";
  const { hand, right } = page as Extract<Page, { hand: Card[] }>;
  const [played, setPlayed] = useState<Card | null>(null);
  /** In the Cursed Eight: how many of the others have answered. */
  const [answered, setAnswered] = useState(0);
  const others = page.kind === "lead" ? (played ? page.follow[played].slice(0, answered) : []) : page.kind === "trick" ? page.trick : [];
  // Seat by seat as they are played: the trick starts left of you, or with you.
  const order = lead ? [0, 1, 2, 3] : [1, 2, 3, 0];
  const cards = order.map((seat) => (seat === 0 ? played : others[seat - 1] ?? null));
  const done = played !== null && (!lead || answered === 3);
  const ok = played === right;
  const inPlay = cards.filter((c): c is Card => c !== null);
  const best = done ? strongest(inPlay.map((card) => ({ card })))!.card : null;
  const taker = best ? order[cards.indexOf(best)] : 0;
  const hurts = page.kind === "trick" ? page.hurts : false;

  useEffect(() => {
    if (!lead || !played || answered >= 3) return;
    const id = window.setTimeout(() => {
      play("play", { rate: 1.07 + answered * 0.07 });
      setAnswered((a) => a + 1);
    }, answered ? 420 : 650);
    return () => clearTimeout(id);
  }, [lead, played, answered]);

  useEffect(() => {
    if (!done) return;
    play(ok ? "win" : hurts ? "penalty_big" : "pass");
    if (!ok) later(() => {
      setPlayed(null);
      setAnswered(0);
    }, 3600);
  }, [done]);

  const pick = (card: Card) => {
    if (played) return;
    play("play");
    setPlayed(card);
  };
  const wrong = typeof w.wrong === "string" ? w.wrong : (played && w.wrong[played]) || "";
  const say = !done ? w.say : ok ? w.right.replace(/\{who\}/g, names[taker]) : wrong;
  const trick = (page.kind === "trick" ? page.trick : []).map((card) => ({ card }));
  return (
    <GameFrame page={page} say={say} tone={done ? (ok ? "good" : hurts ? "bad" : "meh") : ""} solved={done && ok} onDone={onDone} end={end}>
      <div className="w-round danger j-round">
        {order.map((seat, i) => {
          const card = cards[i];
          return (
            <div className="w-seat in" key={seat}>
              <span className={`w-name${seat === 0 ? " you" : ""}`} dir="auto">{names[seat]}</span>
              {card ? (
                <PlayCard key={card} card={card} cost={cardCost(page.game, card)} className={`${card === best ? "best" : best ? "loses" : ""}${seat === 0 || lead ? " landed" : ""}`} />
              ) : (
                <span className="w-slot">{seat === 0 ? "?" : ""}</span>
              )}
              {i === 0 && <span className="w-first">{t("warm.first")}</span>}
            </div>
          );
        })}
      </div>
      {/* Solved: the hand makes room for what to remember and the way on. */}
      {!(done && ok) && <div className="w-hand">
        {hand.map((c) => {
          const v = lead ? null : verdictOf(c, trick, hand);
          return (
            <PlayCard key={c} card={c} cost={cardCost(page.game, c)} className={played === c ? "gone" : ""} onClick={played ? undefined : () => pick(c)}>
              {v && <span className={`w-arrow ${v === "under" ? "down" : "up"}`}><Arrow up={v !== "under"} size={3} /></span>}
            </PlayCard>
          );
        })}
      </div>}
      {!lead && !(done && ok) && <p className="w-legend"><Tip text={t("warm.legend")} /></p>}
    </GameFrame>
  );
}

/** La Grande: the six punishments arrive one by one and add up; then the way out. */
function SumPage({ page, onDone, end }: Props) {
  const w = journeyWords();
  const { pays } = basicsWords().stakes;
  const shown = useSteps((s) => (s > GRANDE.length ? null : s ? 520 : 700));
  const total = GRANDE.slice(0, shown).reduce((sum, [g, k]) => sum + (PUNISH[g] ?? 0) * k, 0);
  const all = shown > GRANDE.length;
  useEffect(() => {
    if (shown && shown <= GRANDE.length) play("penalty", { rate: 0.9 + shown * 0.06 });
    if (all) play("win");
  }, [shown]);
  return (
    <GameFrame page={page} say={w.la_grande.say} solved onDone={onDone} end={end}>
      <div className="j-sum">
        <div className="b-tiles j-six">
          {GRANDE.map(([g, k], i) => (
            <div key={g} className={`j-tile${i < shown ? " in" : ""}`} aria-hidden={i >= shown}>
              <GameSigil id={g} size={2} />
              <b className="b-change bad" dir="ltr">{signed((PUNISH[g] ?? 0) * k)}</b>
            </div>
          ))}
        </div>
        <p className="j-total" dir="ltr">
          <b className="bad" key={total}>{signed(total)}</b> <span dir="auto">{w.inPlay}</span>
        </p>
        <p className={`j-reward${all ? " in" : ""}`}>
          <b dir="ltr">{signed(REWARD.la_grande!)}</b> <span>{pays.la_grande}</span>
        </p>
      </div>
    </GameFrame>
  );
}

/** Jack's Ladder: two rows on the table, three cards in the hand, one fits. */
function LadderPage({ page, onDone, end }: Props) {
  const later = useLater();
  const w = journeyWords().jacks_ladder;
  const { rows, hand, right } = page as Extract<Page, { kind: "ladder" }>;
  const [played, setPlayed] = useState<Card | null>(null);
  const ok = played === right;
  const pick = (card: Card) => {
    if (played) return;
    setPlayed(card);
    if (card === right) play("win");
    else {
      play("pass");
      later(() => setPlayed(null), 3200);
    }
  };
  const say = !played ? w.say : ok ? w.right : typeof w.wrong === "string" ? w.wrong : w.wrong[played];
  return (
    <GameFrame page={page} say={say} tone={played ? (ok ? "good" : "meh") : ""} solved={ok} onDone={onDone} end={end}>
      <div className="j-rows" dir="ltr">
        {rows.map((row) => {
          const suit = suitOf(row[0]);
          const at = (c: Card) => LADDER_ORDER.indexOf(rankOf(c));
          const low = at(row[0]) - 1;
          const high = at(row[row.length - 1]) + 1;
          const placed = ok && suitOf(right) === suit ? right : null;
          return (
            <div className="j-row" key={suit}>
              {low >= 0 && <span className="w-slot j-slot" />}
              {row.map((c) => <img key={c} src={cardImage(c)} alt={cardLabel(c)} draggable={false} />)}
              {placed ? <img key={placed} className="j-new" src={cardImage(placed)} alt={cardLabel(placed)} draggable={false} /> : high < LADDER_ORDER.length && <span className="w-slot j-slot" />}
            </div>
          );
        })}
      </div>
      {!ok && <div className="w-hand j-hand">
        {hand.map((c) => (
          <PlayCard key={c} card={c} className={played === c ? "no" : ""} onClick={played ? undefined : () => pick(c)} />
        ))}
      </div>}
    </GameFrame>
  );
}
