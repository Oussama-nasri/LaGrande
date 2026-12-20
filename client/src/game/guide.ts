// The guided deals of the introduction: one full deal of a game, played
// against real bots, from its last part (ui/journey.tsx), game after game. The
// points are counted on the plates as they fall; the tips read the table and
// say the one thing that matters at that moment.
import type { Card, Contract, PlayerView, Seat } from "../engine/protocol";
import { t } from "../i18n";
import { trialWords } from "../i18n/journey";
import { SUIT_SYMBOL, TRICK_ORDER, cardLabel, rankOf, suitOf } from "./cards";

/** What a player took in the deal: for the score at its end. */
export interface Took {
  tricks: number;
  /** The cards that cost something. */
  cards: Card[];
  /** In Jack's Ladder: 0 for the first out, 1 for the second. */
  place: number | null;
}

export interface GuideView {
  contract: Contract;
  /** The game's page in the introduction (GAMES in ui/journey.tsx). */
  game: number;
  /** Opened again later: the end leads back to the menu, not to a first match. */
  again: boolean;
  /** "intro" waits for the player; "over" shows the score. */
  stage: "intro" | "play" | "over";
  tip: string;
  /** Something can be done right now: the tip lights up. */
  now: boolean;
  /** The deal's points and what earned them, once it is over. */
  points: number[] | null;
  took: Took[];
  master: Seat;
}

/**
 * Deals where the player holds the K♥ and gets the chance to throw it at
 * somebody in the third or fourth round, however they play before that. The
 * first one is the gentlest: they never have to start a round.
 */
export const GUIDE_DEALS = [
  { seed: 503, master: 2 },
  { seed: 892, master: 3 },
  { seed: 484, master: 2 },
  { seed: 1191, master: 1 },
  { seed: 918, master: 1 },
];

/** The games of the introduction, in the order they are taught. */
export const JOURNEY: Contract[] = ["greedy_hands", "diamond_rush", "ladies_night", "kill_the_king", "cursed_eight", "last_call", "la_grande", "jacks_ladder"];

const KING: Card = "KH";
const strength = (c: Card) => TRICK_ORDER.indexOf(rankOf(c));

/** What to tell the player on their turn, and the card to light up, if any. */
export function guideTip(view: PlayerView, contract: Contract): { text: string; card?: Card } {
  const w = trialWords();
  if (contract === "jacks_ladder") return { text: w.ladder };
  const trick = view.current_trick.map(([, card]) => card);
  if (!trick.length) return { text: t("guide.lead") };
  const led = suitOf(trick[0]);
  const suit = SUIT_SYMBOL[led];
  const legal = view.legal.flatMap((a) => (a.type === "play_card" ? [a.value] : []));
  const follows = legal.some((c) => suitOf(c) === led);
  if (contract !== "kill_the_king") {
    if (!follows) return { text: w.void.replace(/\{suit\}/g, suit) };
    return { text: view.tricks_won.some((n) => n > 0) ? t("guide.followAgain", suit) : t("guide.follow", suit) };
  }
  if (!legal.includes(KING)) return { text: view.tricks_won.some((n) => n > 0) ? t("guide.followAgain", suit) : t("guide.follow", suit) };
  if (led !== "H") return { text: t("guide.dump", suit), card: KING };
  const higher = trick.find((c) => suitOf(c) === "H" && strength(c) > strength(KING));
  if (higher) return { text: t("guide.under", cardLabel(higher)), card: KING };
  return { text: legal.length > 1 ? t("guide.hearts") : t("guide.forced") };
}
