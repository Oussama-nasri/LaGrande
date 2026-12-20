// The welcome: the four players side by side, a crown that cannot make up its
// mind, and three reasons to learn the rules.
import type { Snapshot } from "../game/controller";
import { MARK_ART } from "../game/marks";
import { helloWords } from "../i18n/hello";
import { Rich } from "../i18n/Rich";
import { Frame, seatNames, useSteps } from "./basics";
import { OwnFace } from "./facemaker";
import { Face, type Rival } from "./faces";
import { PixelArt } from "./icons";

/** A master's hat of choices: one game picked out of four. */
const ROLE = [
  ".vvvv...vvvv.",
  "vvvvvv.vvvvvv",
  "vvvvvv.vvvvvv",
  "vvvvvv.vvvvvv",
  ".vvvv...vvvv.",
  ".............",
  ".vvvv...gggg.",
  "vvvvvv.gggggg",
  "vvvvvv.gggwgg",
  "vvvvvv.gggggg",
  ".vvvv...gggg.",
];
/** An open eye over the cards: two are gone, one is still to come. */
const SHARP = [
  "....wwwww....",
  "..wwwcccwww..",
  ".wwwcckccwww.",
  "..wwwcccwww..",
  "....wwwww....",
  ".............",
  ".vvv.vvv.www.",
  ".v.v.v.v.wcw.",
  ".v.v.v.v.wcw.",
  ".v.v.v.v.wcw.",
  ".vvv.vvv.www.",
];
/** Two heads: one of them might be a robot. */
const FRIENDS = [
  "..........g..",
  "..........c..",
  "..www...ccccc",
  ".wwwww..ckckc",
  ".wkwkw..ccccc",
  ".wwwww..ckkkc",
  "..www...ccccc",
  ".............",
  "aaaaaaa.ttttt",
  "aaaaaaa.ttttt",
  "aaaaaaa.ttttt",
];

export function Hello({ snap, onDone }: { snap: Snapshot; onDone: () => void }) {
  const w = helloWords();
  const crowned = useSteps(() => 1300, 4);
  const icons = [<PixelArt art={ROLE} size={3} />, <PixelArt art={SHARP} size={3} />, <PixelArt art={FRIENDS} size={3} />];
  return (
    <Frame word={w.title} say={w.say} note={w.promise} onNext={onDone}>
      <div className="h-body">
        <div className="h-faces" dir="ltr">
          {/* From left to right as they sit, you among them. */}
          {seatNames(snap).map((name, seat) => {
            const king = seat === crowned;
            return (
              <div key={seat} className={`h-face${king ? " king" : ""}`}>
                {king && <span className="b-crown" aria-hidden><PixelArt art={MARK_ART.crown} size={3} /></span>}
                {seat === 0 ? <OwnFace code={snap.settings.face} mood={king ? "happy" : "think"} size={3} /> : <Face who={(seat - 1) as Rival} mood={king ? "smug" : "think"} size={3} />}
                <span className={`w-name${seat === 0 ? " you" : ""}`} dir="auto">{name}</span>
              </div>
            );
          })}
        </div>
        <ul className="h-facts">
          {w.facts.map((fact, i) => <li key={i}>{icons[i]}<span><Rich text={fact} terms /></span></li>)}
        </ul>
      </div>
    </Frame>
  );
}
