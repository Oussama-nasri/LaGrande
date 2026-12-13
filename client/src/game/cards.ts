import type { Card, Contract } from "../engine/protocol";
import { ltr, t } from "../i18n";

export type SuitLetter = "S" | "H" | "D" | "C";
export const SUITS: SuitLetter[] = ["S", "H", "D", "C"];
export const SUIT_SYMBOL: Record<SuitLetter, string> = { S: "♠", H: "♥", D: "♦", C: "♣" };
export const isRed = (s: SuitLetter) => s === "H" || s === "D";

/** Ranks from weakest to strongest in a trick (A > 10 > K > Q > J > 9 > 8 > 7). */
export const TRICK_ORDER = ["7", "8", "9", "J", "Q", "K", "10", "A"];
/** Jack's Ladder row order, left to right. */
export const LADDER_ORDER = ["7", "8", "9", "10", "J", "Q", "K", "A"];

export const rankOf = (card: Card) => card.slice(0, -1);
export const suitOf = (card: Card) => card.slice(-1) as SuitLetter;

/** Hand order: suits alternate colours (♠ ♥ ♣ ♦), strongest card first in each. */
const HAND_SUIT_ORDER: SuitLetter[] = ["S", "H", "C", "D"];
export function sortHand(cards: Card[], ladder = false, weakFirst = false): Card[] {
  const order = ladder ? LADDER_ORDER : TRICK_ORDER;
  return [...cards].sort((a, b) => {
    const s = HAND_SUIT_ORDER.indexOf(suitOf(a)) - HAND_SUIT_ORDER.indexOf(suitOf(b));
    if (s !== 0) return s;
    // Beginners read the hand in the same direction as the line of strength.
    return ladder || weakFirst
      ? order.indexOf(rankOf(a)) - order.indexOf(rankOf(b))
      : order.indexOf(rankOf(b)) - order.indexOf(rankOf(a));
  });
}

/** "10♥", kept in reading order inside right-to-left text. */
export const cardLabel = (card: Card) => ltr(`${rankOf(card)}${SUIT_SYMBOL[suitOf(card)]}`);

/** Cards that cost points in a contract: shown face up beside the player who took them. */
export function isPenaltyCard(contract: Contract | null, card: Card): boolean {
  const r = rankOf(card), s = suitOf(card);
  const diamond = s === "D", queen = r === "Q", kh = card === "KH", ec = card === "8C";
  switch (contract) {
    case "diamond_rush": return diamond;
    case "kill_the_king": return kh;
    case "cursed_eight": return ec;
    case "ladies_night": return queen;
    case "la_grande": return diamond || queen || kh || ec;
    default: return false;
  }
}

/** A motif per game, used on the game-choice cards. */
export const CONTRACT_GLYPH: Record<Contract, string> = {
  diamond_rush: "♦",
  kill_the_king: "K♥",
  cursed_eight: "8♣",
  last_call: "8th",
  ladies_night: "Q",
  greedy_hands: "5×",
  la_grande: "★",
  jacks_ladder: "J",
};

/**
 * Penalty sets whose running out ends the deal, and the games where that
 * happens. La Grande is left out on purpose: there, players keep count
 * themselves.
 */
const PENALTY_SETS: { id: "diamonds" | "queens" | "king" | "eight"; contracts: Contract[]; cards: Card[] }[] = [
  { id: "diamonds", contracts: ["diamond_rush"], cards: TRICK_ORDER.map((r) => r + "D") },
  { id: "queens", contracts: ["ladies_night"], cards: ["QS", "QH", "QD", "QC"] },
  { id: "king", contracts: ["kill_the_king"], cards: ["KH"] },
  { id: "eight", contracts: ["cursed_eight"], cards: ["8C"] },
];

/**
 * Messages for penalty sets that have just been fully collected in this deal
 * ("No more queens"). `announced` remembers what was already said.
 */
export function exhaustedSets(contract: Contract | null, collected: Set<Card>, announced: Set<string>): string[] {
  if (!contract) return [];
  const out: string[] = [];
  for (const set of PENALTY_SETS) {
    if (!set.contracts.includes(contract) || announced.has(set.id)) continue;
    if (!set.cards.every((c) => collected.has(c))) continue;
    announced.add(set.id);
    out.push(`${t(`gone.${set.id}`)} · ${t("gone.stops")}`);
  }
  return out;
}
