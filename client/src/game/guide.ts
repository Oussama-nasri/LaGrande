// The guided first game: one hand of Kill the King for someone who has never
// seen the game. It is a real deal against real bots; the tips read the table
// and say the one thing that matters at that moment.
import type { Card, PlayerView } from "../engine/protocol";
import { t } from "../i18n";
import { SUIT_SYMBOL, TRICK_ORDER, cardLabel, rankOf, suitOf } from "./cards";

export interface GuideView {
  /** "intro" waits for the player; "won" and "stuck" are the two endings. */
  stage: "intro" | "play" | "won" | "stuck";
  tip: string;
  /** The King can go right now: the tip lights up. */
  now: boolean;
  /** Who ended up with the King. */
  victim: string;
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

const KING: Card = "KH";
const strength = (c: Card) => TRICK_ORDER.indexOf(rankOf(c));

/** What to tell the player on their turn, and the card to light up, if any. */
export function guideTip(view: PlayerView): { text: string; card?: Card } {
  const trick = view.current_trick.map(([, card]) => card);
  if (!trick.length) return { text: t("guide.lead") };
  const led = suitOf(trick[0]);
  const suit = SUIT_SYMBOL[led];
  const legal = view.legal.flatMap((a) => (a.type === "play_card" ? [a.value] : []));
  if (!legal.includes(KING)) return { text: view.tricks_won.some((n) => n > 0) ? t("guide.followAgain", suit) : t("guide.follow", suit) };
  if (led !== "H") return { text: t("guide.dump", suit), card: KING };
  const higher = trick.find((c) => suitOf(c) === "H" && strength(c) > strength(KING));
  if (higher) return { text: t("guide.under", cardLabel(higher)), card: KING };
  return { text: legal.length > 1 ? t("guide.hearts") : t("guide.forced") };
}
