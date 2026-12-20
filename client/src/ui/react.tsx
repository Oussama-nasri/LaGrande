// Online, the player's own plate opens this: a gesture of their face, or a short
// line, for everybody at the table to see (game/reactions.ts).
import { useEffect, useRef, type CSSProperties } from "react";
import type { Speech } from "../game/controller";
import { GESTURES, LINES, REACTIONS } from "../game/reactions";
import { reactWords } from "../i18n/react";
import { chatWords } from "../i18n/chat";
import { play } from "../audio/sound";
import { Face } from "./faces";

const EDGE = 8, WIDTH = 304;

export function ReactionPicker({ spot, face, onPick, onFace, onChat, onClose }: { spot: Speech["spot"]; face: string | null; onPick: (id: number) => void; onFace: () => void; onChat: () => void; onClose: () => void }) {
  const words = reactWords();
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const away = (e: PointerEvent) => !box.current?.contains(e.target as Node) && onClose();
    const key = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("pointerdown", away, true);
    document.addEventListener("keydown", key);
    box.current?.querySelector("button")?.focus({ preventScroll: true });
    play("click", { rate: 1.4, volume: 0.3 });
    return () => {
      document.removeEventListener("pointerdown", away, true);
      document.removeEventListener("keydown", key);
    };
  }, [onClose]);
  // Over the plate, the tail on the face, the whole box on screen.
  const { clientWidth: width, clientHeight: height } = document.documentElement;
  const w = Math.min(WIDTH, width - 2 * EDGE);
  const left = Math.max(EDGE, Math.min(spot.x - 34, width - w - EDGE));
  const style = { left, width: w, bottom: height - spot.y + 12, ["--tail" as string]: `${Math.round(spot.x - left)}px` } as CSSProperties;
  return (
    <div className="react-picker" role="dialog" aria-label={words.title} style={style} ref={box}>
      <i className="react-tail" aria-hidden />
      {face && (
        <div className="react-faces">
          {GESTURES.map((id, i) => (
            <button key={id} className="react-face" title={words.gestures[i]} aria-label={words.gestures[i]} onClick={() => onPick(id)}>
              <Face who={face} mood={REACTIONS[id].mood} size={2} />
            </button>
          ))}
        </div>
      )}
      <div className="react-lines">
        {LINES.map((id, i) => (
          <button key={id} className="react-line" dir="auto" onClick={() => onPick(id)}>
            {words.lines[i]}
          </button>
        ))}
      </div>
      <div className="react-more">
        <button className="react-own" onClick={onChat}>{chatWords().write}</button>
        <button className="react-own" onClick={onFace}>{face ? words.change : words.make}</button>
      </div>
    </div>
  );
}
