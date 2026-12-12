// The signs that tell players whom to go after: who leads the match, who is on
// form over the last three games, and who is master (and counts double).
import type { PlayerView } from "../engine/protocol";

/** "blaze" is the crown and the comet in one, when one player has both. */
export type Mark = "crown" | "comet" | "blaze";

/** The signs appear from the third game of the match on. */
export const MARKS_FROM_DEAL = 2;

/** Who has the lowest points. Two may share a sign; more, and it says nothing. */
function best(points: number[]): number[] {
  const low = Math.min(...points);
  const seats = [0, 1, 2, 3].filter((s) => points[s] === low);
  return seats.length <= 2 ? seats : [];
}

/** Each seat's sign, from the finished games so far. */
export function marksOf(view: PlayerView): (Mark | null)[] {
  if (view.deals_played < MARKS_FROM_DEAL) return [null, null, null, null];
  const overall = best(view.totals), recent = best(view.recent_points);
  return [0, 1, 2, 3].map((s) => {
    if (overall.includes(s)) return recent.includes(s) ? "blaze" : "crown";
    return recent.includes(s) ? "comet" : null;
  });
}

/** Pixel art, in the colours of ui/icons.tsx. */
export const MARK_ART: Record<Mark | "target", string[]> = {
  crown: [
    "kkk..kkk..kkk",
    "kgkkkkgkkkkgk",
    "kggkkgggkkggk",
    "kgggggggggggk",
    "kgmgggggggggk",
    "kggrggcggrggk",
    "koooooooooook",
    "kkkkkkkkkkkkk",
  ],
  comet: [
    "........kkkkk",
    ".......kkakak",
    ".....kkkakokk",
    "..kkkkaakoak.",
    ".kkrrragoakk.",
    "kkraagggokk..",
    "kragggggak...",
    "kragmmmgrk...",
    "kraggmggrk...",
    "kkraaggrkk...",
    ".kkrrrrkk....",
    "..kkkkkk.....",
  ],
  blaze: [
    "..kkkkkkkkk..",
    ".kkrkkrkkrkk.",
    "kkrakrarkarkk",
    "kraaaaaaaaark",
    "kgkaakgkaakgk",
    "kggkkgggkkggk",
    "kgggggggggggk",
    "kgmgggggggggk",
    "kggrggcggrggk",
    "koooooooooook",
    "kkkkkkkkkkkkk",
  ],
  target: [
    ".....kkkkk.....",
    "...kkkrrrkkk...",
    "..kkrrkkkrrkk..",
    ".kkrkkkrkkkrkk.",
    ".krkkkkkkkkkrk.",
    "kkrkkkkkmmmkrkk",
    "krkkkkkkkkmkkrk",
    "krkkmkmkmmmkkrk",
    "krkkkmkkmkkkkrk",
    "kkrkmkmkmmmkrkk",
    ".krkkkkkkkkkrk.",
    ".kkrkkkrkkkrkk.",
    "..kkrrkkkrrkk..",
    "...kkkrrrkkk...",
    ".....kkkkk.....",
  ],
};
