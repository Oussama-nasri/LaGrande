import { Fragment, type ReactNode } from "react";
import { markTerms } from "./terms";

const STAMP: Record<string, string> = { "~": "stamp bad", "^": "stamp good" };

const paint = (text: string, seen?: Set<number>, wordsOnly?: boolean): ReactNode =>
  markTerms(text, seen, wordsOnly).map((m, i) => (m.kind ? <b key={i} className={`hl ${m.kind}`}>{m.text}</b> : <Fragment key={i}>{m.text}</Fragment>));

/** A text with its important words in colour (see terms.ts). It has no marks of its
 * own, so it is safe for texts with a player's name in them. */
export function Words({ text, wordsOnly }: { text: string; wordsOnly?: boolean }) {
  return <>{paint(text, undefined, wordsOnly)}</>;
}

/** Catalog text with *stars* around the words to show in bold, ~waves~ around what
 * hurts (a red stamp) and ^hats^ around what pays (a green one). With `terms`, the
 * game's words are coloured too. */
export function Rich({ text, terms }: { text: string; terms?: boolean }) {
  const seen = new Set<number>();
  return (
    <>
      {text.split(/(\*[^*]+\*|~[^~]+~|\^[^^]+\^)/).map((part, i) => {
        if (i % 2 === 0) return <Fragment key={i}>{terms ? paint(part, seen) : part}</Fragment>;
        const inner = part.slice(1, -1);
        return <b key={i} className={STAMP[part[0]]}>{terms && part[0] === "*" ? paint(inner, seen) : inner}</b>;
      })}
    </>
  );
}
