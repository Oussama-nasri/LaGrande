// The game's versions and what changed in each, newest first. The list is in
// releases.json: scripts/release.mjs reads it too, and checks the numbers.
import list from "../releases.json";
import type { Lang } from "../i18n";

export type NoteKind = "new" | "changed" | "removed" | "fixed";

export interface Release {
  version: string;
  /** Day of release, as 2026-12-31. */
  date: string;
  /** Something players had stops working: a saved match, a rule, an old link. */
  breaking?: boolean;
  notes: { kind: NoteKind; text: Record<Lang, string> }[];
}

// `satisfies` catches a note that misses a language; JSON cannot tell the kinds.
export const RELEASES = (list satisfies { notes: { text: Record<Lang, string> }[] }[]) as Release[];
export const VERSION = RELEASES[0].version;

const SEEN_KEY = "lagrande.news.v1";

/** The player has not opened the notes of this version yet. */
export const unreadNews = () => localStorage.getItem(SEEN_KEY) !== VERSION;
export const readNews = () => localStorage.setItem(SEEN_KEY, VERSION);
