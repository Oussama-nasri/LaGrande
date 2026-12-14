// The rivals outside the canvas: their speech bubbles over the table, their
// word on a result, and the three of them on the menu.
import { useState, type CSSProperties } from "react";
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

/** A rival's word on a finished game or match. */
export function Word({ word, mood }: { word: Remark; mood: Mood }) {
  return (
    <p className="rival-word">
      <Face who={word.who} mood={mood} size={2} />
      <span className="rival-quote">
        <b>{botNames()[word.who]}</b>
        <q>{word.text}</q>
      </span>
    </p>
  );
}

/** The better they play, the meaner they look. */
const LOOK: Record<Difficulty, Mood> = { easy: "happy", medium: "calm", hard: "mad" };

/** Everybody at the table: the player first, whose face is theirs to make, then the rivals. */
export function Rivals({ snap, onFace }: { snap: Snapshot; onFace: () => void }) {
  const [open, setOpen] = useState<Rival | null>(null);
  const names = botNames();
  const look = LOOK[snap.settings.difficulty];
  const { face, name } = snap.settings;
  const made = !!decode(face);
  const words = faceWords();
  return (
    <div className="foes">
      <div className="foe-row">
        <button className={`foe own${made ? "" : " unmade"}`} onClick={onFace}>
          <OwnFace code={face} size={3} />
          <span className="foe-name" dir="auto">{playerName(name)}</span>
          <span className="foe-title">{made ? words.edit : words.make}</span>
        </button>
        {([0, 1, 2] as Rival[]).map((who) => (
          <button
            key={who}
            className={`foe${open === who ? " on" : ""}`}
            aria-expanded={open === who}
            onClick={() => {
              play("click", { rate: [1.15, 0.62, 1.7][who] });
              setOpen(open === who ? null : who);
            }}
          >
            <Face who={who} mood={open === who ? "smug" : look} size={3} />
            <span className="foe-name">{names[who]}</span>
            <span className="foe-title">{voiceIn(lang(), who).title}</span>
          </button>
        ))}
      </div>
      {open !== null && (
        <p className="foe-bio" key={open}>
          {voiceIn(lang(), open).bio}
          {snap.past[open].last && <b>{t("rivals.record", names[open], snap.past[open].ahead, snap.past[open].behind)}</b>}
        </p>
      )}
    </div>
  );
}
