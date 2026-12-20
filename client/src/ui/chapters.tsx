// The opening page of each part of the introduction. The three parts are three
// cards: those behind you lie open, this one turns over, the rest wait face down.
import { useEffect } from "react";
import { play } from "../audio/sound";
import { chapterNumber, chapterWords } from "../i18n/chapters";
import { backImage } from "../table/cardArt";
import { Frame } from "./basics";
import { PixelArt } from "./icons";

/** A table for four, an open book of words, a set of games. */
const ART = [
  [
    "......w......",
    ".....www.....",
    "...ggggggg...",
    "..gvvvvvvvg..",
    ".gvvvvvvvvvg.",
    "wgvvvvvvvvvgw",
    "wgvvvvvvvvvgw",
    "wgvvvvvvvvvgw",
    ".gvvvvvvvvvg.",
    "..gvvvvvvvg..",
    "...ggggggg...",
    ".....ccc.....",
    "......c......",
  ],
  [
    ".............",
    ".www.....www.",
    "wwwwww.wwwwww",
    "wcccww.wwcccw",
    "wwwwww.wwwwww",
    "wccccw.wccccw",
    "wwwwww.wwwwww",
    "wcccww.wwcccw",
    "wwwwww.wwwwww",
    "wwwwwwgwwwwww",
    ".ooooooooooo.",
    ".............",
    ".............",
  ],
  [
    ".aaaa...tttt.",
    "aaaaaa.tttttt",
    "aaaaaa.tttttt",
    "aaaaaa.tttttt",
    "aaaaaa.tttttt",
    ".aaaa...tttt.",
    ".............",
    ".rrrr...gggg.",
    "rrrrrr.gggggg",
    "rrrrrr.gggggg",
    "rrrrrr.gggggg",
    "rrrrrr.gggggg",
    ".rrrr...gggg.",
  ],
];

/** `open` says which parts the player has reached; those can be tapped to go there. */
export function Chapter({ at, open, onPick, onDone }: { at: number; open: (i: number) => boolean; onPick: (i: number) => void; onDone: () => void }) {
  const words = chapterWords();
  useEffect(() => {
    const id = window.setTimeout(() => play("deal"), 350);
    return () => clearTimeout(id);
  }, [at]);
  return (
    <Frame word={`${chapterNumber(at)} · ${words[at][0]}`} say={words[at][1]} onNext={onDone}>
      <ol className="c-row">
        {words.map(([name], i) => {
          const face = i === at || open(i);
          return (
            <li key={i} className={i === at ? "now" : i < at ? "done" : ""}>
              <button className="c-card" disabled={i === at || !face} onClick={() => { play("click"); onPick(i); }} aria-label={`${chapterNumber(i)} · ${name}`} aria-current={i === at ? "step" : undefined}>
                <img src={backImage()} alt="" draggable={false} />
                {face && (
                  <span className="c-face" aria-hidden>
                    <b>{chapterNumber(i)}</b>
                    <i><PixelArt art={ART[i]} /></i>
                    <b>{chapterNumber(i)}</b>
                  </span>
                )}
              </button>
              <span className="c-name" aria-hidden>{name}</span>
            </li>
          );
        })}
      </ol>
    </Frame>
  );
}
