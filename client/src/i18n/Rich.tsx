import { Fragment } from "react";

const STAMP: Record<string, string> = { "~": "stamp bad", "^": "stamp good" };

/** Catalog text with *stars* around the words to show in bold, ~waves~ around what
 * hurts (a red stamp) and ^hats^ around what pays (a green one). */
export function Rich({ text }: { text: string }) {
  return (
    <>
      {text.split(/(\*[^*]+\*|~[^~]+~|\^[^^]+\^)/).map((part, i) => (i % 2 ? <b key={i} className={STAMP[part[0]]}>{part.slice(1, -1)}</b> : <Fragment key={i}>{part}</Fragment>))}
    </>
  );
}
