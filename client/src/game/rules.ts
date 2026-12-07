// A small copy of the table rules, for the lessons only. Lessons set up a few
// chosen cards and script the bots, which the match engine does not do; the
// real games are always played by the engine.
import type { Card, Contract, Seat } from "../engine/protocol";
import { LADDER_ORDER, TRICK_ORDER, rankOf, suitOf } from "./cards";
import type { Passing } from "./model";

const strength = (card: Card) => TRICK_ORDER.indexOf(rankOf(card));

/** The cards a player may play to the current trick: the led suit if they hold it. */
export function legalForTrick(hand: Card[], trick: { seat: Seat; card: Card }[]): Card[] {
  if (trick.length === 0) return [...hand];
  const led = suitOf(trick[0].card);
  const follow = hand.filter((c) => suitOf(c) === led);
  return follow.length ? follow : [...hand];
}

/** Who takes a full trick: the highest card of the led suit. */
export function trickWinner(trick: { seat: Seat; card: Card }[]): Seat {
  const led = suitOf(trick[0].card);
  let best = trick[0];
  for (const t of trick) if (suitOf(t.card) === led && strength(t.card) > strength(best.card)) best = t;
  return best.seat;
}

/** The points a trick costs its winner, before the master's doubling. */
export function trickPoints(contract: Contract | null, cards: Card[], lastTrick: boolean): number {
  const diamonds = cards.filter((c) => suitOf(c) === "D").length * 5;
  const queens = cards.filter((c) => rankOf(c) === "Q").length * 20;
  const king = cards.includes("KH") ? 60 : 0;
  const eight = cards.includes("8C") ? 60 : 0;
  const last = lastTrick ? 40 : 0;
  switch (contract) {
    case "diamond_rush": return diamonds;
    case "kill_the_king": return king;
    case "cursed_eight": return eight;
    case "last_call": return last;
    case "ladies_night": return queens;
    case "greedy_hands": return 5;
    case "la_grande": return diamonds + queens + king + eight + last + 5;
    default: return 0;
  }
}

/** Jack's Ladder: whether a card can be laid next to its row's ends (or is a Jack). */
export function fitsLadder(card: Card, ladder: Card[]): boolean {
  const suit = suitOf(card);
  const rank = LADDER_ORDER.indexOf(rankOf(card));
  if (rankOf(card) === "J") return true;
  const row = ladder.filter((c) => suitOf(c) === suit).map((c) => LADDER_ORDER.indexOf(rankOf(c)));
  if (!row.length) return false;
  return rank === Math.min(...row) - 1 || rank === Math.max(...row) + 1;
}

export function legalForLadder(hand: Card[], ladder: Card[]): Card[] {
  return hand.filter((c) => fitsLadder(c, ladder));
}

/** "must" when nothing fits; "may" when only aces fit and the hand has other cards. */
export function ladderPassing(hand: Card[], ladder: Card[]): Passing {
  const fits = legalForLadder(hand, ladder);
  if (!fits.length) return "must";
  if (hand.length > 1 && fits.every((c) => rankOf(c) === "A")) return "may";
  return null;
}
