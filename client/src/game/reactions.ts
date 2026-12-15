// What friends can send each other in an online room: a gesture of their face,
// or a short line in a bubble (with a gesture to match). Only the number
// travels; each browser says the line in its own language (i18n/react.ts).
// Numbers are kept forever: add new ones at the end, below the server's
// limit of 32 (crates/server/src/room.rs, REACTIONS).
import type { Mood } from "../ui/faces";

export interface Reaction {
  mood: Mood;
  /** Says a line too (its words are in i18n/react.ts, in this order). */
  line: boolean;
}

export const REACTIONS: Reaction[] = [
  // Gestures only.
  { mood: "happy", line: false },
  { mood: "smug", line: false },
  { mood: "hurt", line: false },
  { mood: "mad", line: false },
  { mood: "think", line: false },
  // Lines: well played, oops, hurry up, ouch, take that, why me, good game, thanks.
  { mood: "happy", line: true },
  { mood: "hurt", line: true },
  { mood: "think", line: true },
  { mood: "hurt", line: true },
  { mood: "smug", line: true },
  { mood: "mad", line: true },
  { mood: "happy", line: true },
  { mood: "happy", line: true },
];

export const GESTURES = REACTIONS.flatMap((r, id) => (r.line ? [] : [id]));
export const LINES = REACTIONS.flatMap((r, id) => (r.line ? [id] : []));

/** The shortest time between two reactions (the server drops quicker ones). */
export const REACT_GAP_MS = 1100;
