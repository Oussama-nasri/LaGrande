// The rivals outside the canvas: their speech bubbles over the table, their
// word on a result, and everybody at the table under the menu's logo.
import { useEffect, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import type { Difficulty, Snapshot, Speech } from "../game/controller";
import type { Remark } from "../game/rivals";
import { play } from "../audio/sound";
import { botNames, lang, playerName, t } from "../i18n";
import { faceWords } from "../i18n/face";
import { voiceIn } from "../i18n/talk";
import { decode } from "./avatar";
import { OwnFace } from "./facemaker";
import { Face, type Mood, type Rival } from "./faces";

const EDGE = 8;

/** Hangs by the rival's plate; never in the way of a click. */
export function SpeechBubble({ speech }: { speech: Speech }) {
  const { x, y, side, room } = speech.spot;
  const { clientWidth: width, clientHeight: height } = document.documentElement;
  // The tail stays on the face, the words stay on screen.
  const start = x < width * 0.55;
  const from = start ? x : width - x;
  const inset = side === "beside" ? x + 14 : Math.max(EDGE, from - 30);
  const style = {
    [start || side === "beside" ? "left" : "right"]: inset,
    ...(side === "over" ? { bottom: height - y + 12 } : { top: side === "under" ? y + 12 : y }),
    ...(Number.isFinite(room) ? { maxWidth: `min(17rem, ${Math.round(Math.max(130, room + from - inset))}px)` } : {}),
    ["--tail" as string]: `${Math.round(from - inset)}px`,
    animationDuration: `${speech.duration}ms`,
  } as CSSProperties;
  return (
    <div className={`speech ${side} ${start ? "from-left" : "from-right"}`} style={style} role="status">
      <i className="speech-tail" aria-hidden />
      <span dir="auto">{speech.text}</span>
    </div>
  );
}

/**
 * A rival's word on a finished game or match. It pops up in the bottom
 * corner of the screen, out of the way of the scores.
 */
export function Word({ word, mood }: { word: Remark; mood: Mood }) {
  return createPortal(
    <p className="rival-word" role="status">
      <Face who={word.who} mood={mood} size={2} />
      <span className="rival-quote">
        <b>{botNames()[word.who]}</b>
        <q dir="auto">{word.text}</q>
      </span>
    </p>,
    document.body,
  );
}

/** The better they play, the meaner they look. */
const LOOK: Record<Difficulty, Mood> = { easy: "happy", medium: "calm", hard: "mad" };

const pickOne = <T,>(list: T[]): T => list[Math.floor(Math.random() * list.length)];

/**
 * Everybody at the table, sitting behind its edge under the logo: the player
 * first, whose face is theirs to make, then the rivals, who take turns to say
 * something (what they remember of the last match, if there was one).
 */
export function Seats({ snap, onFace }: { snap: Snapshot; onFace: () => void }) {
  const [open, setOpen] = useState<Rival | null>(null);
  const [said, setSaid] = useState<{ who: Rival; text: string; n: number } | null>(null);
  const names = botNames();
  const look = LOOK[snap.settings.difficulty];
  const { face, name, talk } = snap.settings;
  const made = !!decode(face);
  const words = faceWords();
  const language = lang();

  useEffect(() => {
    if (!talk) return setSaid(null);
    let n = 0;
    let next = Math.floor(Math.random() * 3);
    const speak = () => {
      const who = (next++ % 3) as Rival;
      const { last } = snap.past[who];
      const lines = voiceIn(language, who).lines;
      setSaid({ who, text: pickOne(last === "ahead" ? lines.beaten : last === "behind" ? lines.ahead : lines.hello), n: ++n });
    };
    const first = setTimeout(speak, 700);
    const every = setInterval(speak, 5200);
    return () => {
      clearTimeout(first);
      clearInterval(every);
    };
    // The past is read when they speak; a new one comes with the next line.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [talk, language]);

  return (
    <div className="seats" role="group" aria-label={t("menu.table")}>
      <div className="seat-row">
        <button className={`seat own${made ? "" : " unmade"}`} onClick={onFace}>
          <OwnFace code={face} size={4} />
          <span className="seat-plate">
            <span className="seat-name" dir="auto">{playerName(name)}</span>
            <span className="seat-title">{made ? words.edit : words.make}</span>
          </span>
        </button>
        {([0, 1, 2] as Rival[]).map((who) => {
          const talking = said?.who === who;
          return (
            <button
              key={who}
              className={`seat seat-${who}${open === who ? " on" : ""}${talking ? " talking" : ""}`}
              aria-expanded={open === who}
              onClick={() => {
                play("click", { rate: [1.15, 0.62, 1.7][who] });
                setOpen(open === who ? null : who);
              }}
            >
              {talking && (
                <span className="seat-speech" key={said.n} role="status">
                  <span dir="auto">{said.text}</span>
                </span>
              )}
              <Face who={who} mood={open === who ? "smug" : talking ? "happy" : look} size={4} />
              <span className="seat-plate">
                <span className="seat-name">{names[who]}</span>
                <span className="seat-title">{voiceIn(language, who).title}</span>
              </span>
            </button>
          );
        })}
      </div>
      {open !== null && (
        <p className="seat-bio" key={open}>
          {voiceIn(language, open).bio}
          {snap.past[open].last && <b>{t("rivals.record", names[open], snap.past[open].ahead, snap.past[open].behind)}</b>}
        </p>
      )}
    </div>
  );
}
