import type { Card, Contract } from "../engine/protocol";

export type SuitLetter = "S" | "H" | "D" | "C";
export const SUITS: SuitLetter[] = ["S", "H", "D", "C"];
export const SUIT_SYMBOL: Record<SuitLetter, string> = { S: "♠", H: "♥", D: "♦", C: "♣" };
export const SUIT_NAME: Record<SuitLetter, string> = { S: "spades", H: "hearts", D: "diamonds", C: "clubs" };
export const isRed = (s: SuitLetter) => s === "H" || s === "D";

/** Ranks from weakest to strongest in a trick (A > 10 > K > Q > J > 9 > 8 > 7). */
export const TRICK_ORDER = ["7", "8", "9", "J", "Q", "K", "10", "A"];
/** Jack's Ladder row order, left to right. */
export const LADDER_ORDER = ["7", "8", "9", "10", "J", "Q", "K", "A"];

export const rankOf = (card: Card) => card.slice(0, -1);
export const suitOf = (card: Card) => card.slice(-1) as SuitLetter;

/** Hand order: suits alternate colours (♠ ♥ ♣ ♦), strongest card first in each. */
const HAND_SUIT_ORDER: SuitLetter[] = ["S", "H", "C", "D"];
export function sortHand(cards: Card[], ladder = false): Card[] {
  const order = ladder ? LADDER_ORDER : TRICK_ORDER;
  return [...cards].sort((a, b) => {
    const s = HAND_SUIT_ORDER.indexOf(suitOf(a)) - HAND_SUIT_ORDER.indexOf(suitOf(b));
    if (s !== 0) return s;
    return ladder
      ? order.indexOf(rankOf(a)) - order.indexOf(rankOf(b))
      : order.indexOf(rankOf(b)) - order.indexOf(rankOf(a));
  });
}

export function cardName(card: Card): string {
  const names: Record<string, string> = { A: "Ace", K: "King", Q: "Queen", J: "Jack" };
  const r = rankOf(card);
  return `${names[r] ?? r} of ${SUIT_NAME[suitOf(card)]}`;
}

export const cardLabel = (card: Card) => `${rankOf(card)}${SUIT_SYMBOL[suitOf(card)]}`;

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

/** One-line reminders shown in the top bar during a deal. */
export const CONTRACT_SHORT: Record<Contract, string> = {
  diamond_rush: "Avoid diamonds — 5 each",
  kill_the_king: "Avoid the K♥ — 60, then the deal stops",
  cursed_eight: "Avoid the 8♣ — 60, then the deal stops",
  last_call: "Avoid the last trick — 40",
  ladies_night: "Avoid queens — 20 each",
  greedy_hands: "Avoid tricks — 5 each",
  la_grande: "Every trick rule at once",
  jacks_ladder: "Empty your hand first: −100, second −50. Aces play again",
};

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

/** Penalty sets that can run out during a deal, and the games they matter in. */
const PENALTY_SETS: { id: string; contracts: Contract[]; cards: Card[]; text: string }[] = [
  { id: "diamonds", contracts: ["diamond_rush", "la_grande"], cards: TRICK_ORDER.map((r) => r + "D"), text: "No more diamonds" },
  { id: "queens", contracts: ["ladies_night", "la_grande"], cards: ["QS", "QH", "QD", "QC"], text: "No more queens" },
  { id: "king", contracts: ["kill_the_king", "la_grande"], cards: ["KH"], text: "The K♥ is gone" },
  { id: "eight", contracts: ["cursed_eight", "la_grande"], cards: ["8C"], text: "The 8♣ is gone" },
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
    out.push(contract === "la_grande" ? set.text : `${set.text} · the deal stops`);
  }
  return out;
}
