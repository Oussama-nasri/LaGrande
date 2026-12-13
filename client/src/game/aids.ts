// Card help: what a new player needs to see instead of remember. Which card is
// winning, what each of your cards would do, what a card costs, and the line
// of strength. All of it comes from what is public on the table plus your own
// hand; nothing here peeks, and nothing counts played cards for you.
import type { Card, Contract, Seat } from "../engine/protocol";
import { TRICK_ORDER, rankOf, suitOf, type SuitLetter } from "./cards";
import type { TableModel } from "./model";

/** "full" shows everything, "light" leaves the arrows and introductions out. */
export type Help = "full" | "light" | "off";

export const strength = (card: Card) => TRICK_ORDER.indexOf(rankOf(card));

/** The card winning a trick: the strongest of the suit it started with. */
export function strongest<T extends { card: Card }>(trick: T[]): T | null {
  if (!trick.length) return null;
  const led = suitOf(trick[0].card);
  return trick.reduce((best, x) => (suitOf(x.card) === led && strength(x.card) > strength(best.card) ? x : best), trick[0]);
}

/**
 * What playing a card does, as far as anybody can know now:
 * under: it cannot take the trick; takes: it surely takes it;
 * top: the strongest for now, but somebody may still beat it.
 */
export type Verdict = "under" | "takes" | "top";

export function verdictOf(card: Card, trick: { card: Card }[], hand: Card[]): Verdict | null {
  const suit = trick.length ? suitOf(trick[0].card) : suitOf(card);
  const best = strongest(trick);
  if (best && (suitOf(card) !== suit || strength(card) < strength(best.card))) return "under";
  if (trick.length === 3) return "takes";
  // Nobody can beat it when every stronger card is in your own hand (or it is the ace).
  const beatable = TRICK_ORDER.slice(strength(card) + 1).some((r) => !hand.includes(r + suit));
  if (!beatable) return "takes";
  // Starting a round says little about the others: only sure things are marked.
  return best ? "top" : null;
}

/** What a card itself costs whoever takes it, before the master's doubling. */
export function cardCost(contract: Contract | null, card: Card): number {
  const diamond = suitOf(card) === "D" ? 5 : 0;
  const queen = rankOf(card) === "Q" ? 20 : 0;
  const king = card === "KH" ? 60 : 0;
  const eight = card === "8C" ? 60 : 0;
  switch (contract) {
    case "diamond_rush": return diamond;
    case "ladies_night": return queen;
    case "kill_the_king": return king;
    case "cursed_eight": return eight;
    case "la_grande": return diamond + queen + king + eight;
    default: return 0;
  }
}

/** The line of strength beside the hand: eight ranks, and where everybody stands on it. */
export interface LineView {
  /** The suit of the round, once somebody started it. */
  suit: SuitLetter | null;
  /** Ranks of that suit in your hand, and on the table. */
  mine: string[];
  table: string[];
  best: { rank: string; card: Card; seat: Seat } | null;
  /** Your turn: start a round, follow, or throw any card. Null while others play. */
  turn: "lead" | "follow" | "free" | null;
  /** Free to throw anything: the costliest card in hand, the one to get rid of. */
  dump: Card | null;
  help: Help;
}

export function lineOf(m: TableModel): LineView | null {
  if (!m.help || m.phase !== "playing" || !m.contract || m.contract === "jacks_ladder") return null;
  const suit = m.trick.length ? suitOf(m.trick[0].card) : null;
  const best = strongest(m.trick);
  const mine = suit ? m.hand.filter((c) => suitOf(c) === suit).map(rankOf) : [];
  const turn = m.playable ? (!suit ? "lead" : mine.length ? "follow" : "free") : null;
  const cost = (c: Card) => cardCost(m.contract, c);
  const costly = [...m.hand].sort((a, b) => cost(b) - cost(a) || strength(b) - strength(a))[0];
  return {
    suit,
    mine,
    table: m.trick.filter((x) => suitOf(x.card) === suit).map((x) => rankOf(x.card)),
    best: best && { rank: rankOf(best.card), card: best.card, seat: best.seat },
    turn,
    dump: turn === "free" && costly && cost(costly) ? costly : null,
    help: m.help,
  };
}

/**
 * A gentle first choice for a beginner's hand, for when the engine would pick
 * La Grande: that one has every rule at once, so it is never suggested to them.
 * Rough on purpose: how much trouble the hand invites, times what is at stake.
 */
export function gentleGame(hand: Card[], open: Contract[]): Contract | null {
  const share = (cards: Card[]) => (cards.length ? cards.reduce((sum, c) => sum + strength(c) / 7, 0) / cards.length : 0);
  const all = share(hand);
  const ofSuit = (s: SuitLetter) => hand.filter((c) => suitOf(c) === s);
  const beats = (s: SuitLetter, rank: string) => ofSuit(s).some((c) => strength(c) > TRICK_ORDER.indexOf(rank));
  const lowest = Math.min(...hand.map(strength)) / 7;
  const risk: Partial<Record<Contract, number>> = {
    diamond_rush: 40 * (0.5 * all + 0.5 * share(ofSuit("D"))),
    ladies_night: 80 * all,
    kill_the_king: 60 * (hand.includes("KH") || beats("H", "K") ? 0.6 : 0.5 * all),
    cursed_eight: 60 * (hand.includes("8C") ? 0.3 : share(ofSuit("C"))),
    // One card low enough to lose the last round is all it takes.
    last_call: 40 * (0.2 + lowest),
    greedy_hands: 40 * all,
  };
  const games = open.filter((c) => risk[c] !== undefined);
  return games.length ? games.reduce((a, b) => (risk[b]! < risk[a]! ? b : a)) : null;
}
