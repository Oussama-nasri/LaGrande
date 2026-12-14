// Where the player makes their own face: a mirror that blinks, looks at the
// pointer and pulls faces, and every choice shown on the face made so far.
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { Controller, Snapshot } from "../game/controller";
import { play } from "../audio/sound";
import { faceWords, type FaceTab } from "../i18n/face";
import { playerName, t } from "../i18n";
import { TEMPER_IDS, countOf, decode, encode, hatTakesColor, randomLook, type Gaze, type Look, type Part } from "./avatar";
import { BACKS, CLOTHS, HAIRS, IRISES, SKINS } from "./avatarArt";
import { FACE_SIZE, Face, faceBack, facePixels, type Mood } from "./faces";

const MOODS: Mood[] = ["calm", "think", "happy", "hurt", "smug", "mad"];

const TABS: { id: FaceTab; parts: Exclude<Part, "temper">[] }[] = [
  { id: "face", parts: ["skin", "shape", "nose", "marks"] },
  { id: "hair", parts: ["hair", "hairColor"] },
  { id: "eyes", parts: ["eyes", "iris", "brows", "glasses"] },
  { id: "mouth", parts: ["mouth", "beard"] },
  { id: "extras", parts: ["hat", "hatColor", "ears"] },
  { id: "clothes", parts: ["clothes", "cloth", "back"] },
  { id: "temper", parts: [] },
];

/** Parts chosen by colour, not by picture. */
const COLORS: Partial<Record<Part, string[]>> = { skin: SKINS, hairColor: HAIRS, iris: IRISES, hatColor: CLOTHS, cloth: CLOTHS, back: BACKS };

/** Who is in the mirror the first time: somebody, but nobody in costume. */
const stranger = (): Look => ({ ...randomLook(), hairColor: Math.floor(Math.random() * 5), beard: 0, marks: 0, glasses: 0, hat: 0, ears: 0, mouth: 0, brows: 0, temper: 0 });

/** One pixel per pixel, scaled up by the browser: light enough for dozens at once. */
function FaceCanvas({ code, mood = "calm", blink = false, gaze = 0, className = "" }: { code: string; mood?: Mood; blink?: boolean; gaze?: Gaze; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const g = ref.current?.getContext("2d");
    if (!g) return;
    g.fillStyle = faceBack(code);
    g.fillRect(0, 0, FACE_SIZE, FACE_SIZE);
    facePixels(code, mood, blink, gaze).forEach((row, y) =>
      row.forEach((c, x) => {
        if (!c) return;
        g.fillStyle = c;
        g.fillRect(x, y, 1, 1);
      }),
    );
  }, [code, mood, blink, gaze]);
  return <canvas ref={ref} width={FACE_SIZE} height={FACE_SIZE} className={`face-canvas ${className}`} aria-hidden />;
}

const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** The face, alive: `asked` is the mood the player wants to see, until it wears off. */
function Mirror({ code, asked }: { code: string; asked: { mood: Mood; id: number } | null }) {
  const box = useRef<HTMLDivElement>(null);
  const [mood, setMood] = useState<Mood>("calm");
  const [blink, setBlink] = useState(false);
  const [gaze, setGaze] = useState<Gaze>(1);

  // Left alone, it goes through its moods by itself.
  useEffect(() => {
    let timer = 0, next = 1;
    const wander = (m: Mood, ms: number) => {
      setMood(m);
      if (still()) return;
      timer = window.setTimeout(() => (m === "calm" ? wander(MOODS[1 + (next++ % 5)], 1900) : wander("calm", 1600)), ms);
    };
    if (asked) wander(asked.mood, 4000);
    else wander("calm", 1800);
    return () => window.clearTimeout(timer);
  }, [asked]);

  // Every change of mood happens behind a blink, with a little bounce.
  useEffect(() => {
    if (still()) return;
    setBlink(true);
    const open = window.setTimeout(() => setBlink(false), 90);
    const up = mood === "happy" || mood === "smug" || mood === "think";
    box.current?.animate(
      [{ transform: up ? "scale(0.94, 1.07)" : "scale(1.06, 0.92)" }, { transform: up ? "scale(1.03, 0.98)" : "scale(0.98, 1.03)", offset: 0.5 }, { transform: "scale(1)" }],
      { duration: 340, easing: "ease-out" },
    );
    return () => window.clearTimeout(open);
  }, [mood]);

  useEffect(() => {
    let timer = 0;
    const later = () => {
      timer = window.setTimeout(() => {
        setBlink(true);
        timer = window.setTimeout(() => {
          setBlink(false);
          later();
        }, 120);
      }, 1800 + Math.random() * 3200);
    };
    later();
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    const look = (e: PointerEvent) => {
      const r = box.current?.getBoundingClientRect();
      if (r) setGaze(e.clientX < r.left + r.width / 2 ? -1 : 1);
    };
    window.addEventListener("pointermove", look);
    return () => window.removeEventListener("pointermove", look);
  }, []);

  return (
    <div className="fm-mirror" ref={box}>
      <FaceCanvas code={code} mood={mood} blink={blink} gaze={gaze} />
    </div>
  );
}

/** How a choice is shown: eyes open and uncovered for the eyes, a big smile for the teeth. */
function preview(look: Look, part: Part, i: number): { code: string; mood: Mood } {
  const plain: Partial<Look> = {};
  if (["eyes", "brows", "glasses", "mouth"].includes(part)) plain.temper = 0;
  if (part === "eyes" || part === "brows") plain.glasses = 0;
  const teeth = part === "mouth" && [3, 5, 6].includes(i);
  return { code: encode({ ...look, ...plain, [part]: i }), mood: teeth ? "happy" : "calm" };
}

function Choices({ look, part, label, onPick }: { look: Look; part: Part; label: string; onPick: (i: number) => void }) {
  const colors = COLORS[part];
  return (
    <div className="fm-part">
      <h3>{label}</h3>
      <div className={colors ? "fm-swatches" : "fm-grid"} role="radiogroup" aria-label={label}>
        {Array.from({ length: countOf(part) }, (_, i) => {
          const on = look[part] === i;
          const shown = colors ? null : preview(look, part, i);
          return (
            <button key={i} type="button" role="radio" aria-checked={on} aria-label={`${label} ${i + 1}`} className={on ? "on" : ""} style={colors ? { background: colors[i] } : undefined} onClick={() => onPick(i)}>
              {shown && <FaceCanvas {...shown} />}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function FaceMaker({ controller, snap, onClose }: { controller: Controller; snap: Snapshot; onClose: () => void }) {
  const w = faceWords();
  const [past, setPast] = useState<Look[]>(() => [decode(snap.settings.face) ?? stranger()]);
  const [tab, setTab] = useState<FaceTab>("face");
  const [asked, setAsked] = useState<{ mood: Mood; id: number } | null>(null);
  const body = useRef<HTMLDivElement>(null);
  const tabs = useRef<HTMLDivElement>(null);
  const look = past[past.length - 1];
  const code = encode(look);
  const temper = w.tempers[TEMPER_IDS[look.temper]];

  const show = (mood: Mood) => setAsked((a) => ({ mood, id: (a?.id ?? 0) + 1 }));
  const change = (next: Look) => {
    if (encode(next) !== code) setPast((p) => [...p.slice(-60), next]);
  };
  const pick = (part: Part, i: number) => {
    play("click", { rate: 1 + (i % 6) * 0.06 });
    change({ ...look, [part]: i });
    // Show off the choice: teeth need a smile, and eyes look out over dark glasses.
    show(part === "mouth" || part === "temper" ? "happy" : part === "eyes" || part === "iris" ? "think" : "calm");
  };
  const open = (id: FaceTab) => {
    play("click");
    setTab(id);
    body.current?.scrollTo(0, 0);
    // On a phone the row of tabs is wider than the screen: bring the next ones in.
    tabs.current?.children[TABS.findIndex((x) => x.id === id)]?.scrollIntoView({ inline: "center", block: "nearest", behavior: "smooth" });
  };
  const current = TABS.find((x) => x.id === tab)!;

  return (
    <div className="scrim fm-scrim">
      <div className="panel facemaker" role="dialog" aria-label={w.title}>
        <div className="modal-head">
          <h2>{w.title}</h2>
          <button className="close" onClick={onClose} aria-label={t("close")}>×</button>
        </div>

        <section className="fm-stage">
          <Mirror code={code} asked={asked} />
          <div className="fm-about">
            <input type="text" value={snap.settings.name} maxLength={14} onChange={(e) => controller.updateSettings({ name: e.target.value })} placeholder={playerName("")} aria-label={t("menu.name")} dir="auto" />
            <button type="button" className="fm-temper" onClick={() => open("temper")}>{temper.name}</button>
          </div>
          <div className="fm-moods" role="group" aria-label={w.tryIt}>
            {MOODS.map((m) => (
              <button key={m} type="button" onClick={() => { play("click", { rate: 0.8 + MOODS.indexOf(m) * 0.12 }); show(m); }}>
                <FaceCanvas code={code} mood={m} gaze={1} />
                <span>{w.moods[m]}</span>
              </button>
            ))}
          </div>
        </section>

        <section className="fm-choose">
          <div className="fm-tabs" role="tablist" ref={tabs}>
            {TABS.map(({ id }) => (
              <button key={id} type="button" role="tab" aria-selected={tab === id} className={tab === id ? "on" : ""} onClick={() => open(id)}>{w.tabs[id]}</button>
            ))}
          </div>
          <div className="fm-body" ref={body} role="tabpanel">
            {current.parts.map((part) =>
              // A bare head has no hat to colour, and a banana peel is yellow.
              part === "hatColor" && !hatTakesColor(look.hat) ? null : <Choices key={part} look={look} part={part} label={w.parts[part]} onPick={(i) => pick(part, i)} />,
            )}
            {tab === "temper" && (
              <div className="fm-part">
                <h3>{w.how}</h3>
                <div className="fm-tempers" role="radiogroup" aria-label={w.how}>
                  {TEMPER_IDS.map((id, i) => (
                    <button key={id} type="button" role="radio" aria-checked={look.temper === i} className={look.temper === i ? "on" : ""} onClick={() => pick("temper", i)}>
                      <span className="fm-faces">
                        {(["happy", "hurt", "mad"] as Mood[]).map((m) => <FaceCanvas key={m} code={encode({ ...look, temper: i })} mood={m} />)}
                      </span>
                      <b>{w.tempers[id].name}</b>
                      <small>{w.tempers[id].note}</small>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </section>

        <div className="fm-actions">
          <button type="button" className="btn violet" onClick={() => { play("pass", { rate: 1.3 }); change(randomLook()); show("happy"); }}>{w.surprise}</button>
          <button type="button" className="btn" disabled={past.length < 2} onClick={() => { play("click", { rate: 0.8 }); setPast((p) => p.slice(0, -1)); }}>{w.undo}</button>
          <button type="button" className="btn primary" onClick={() => { play("chime"); controller.updateSettings({ face: code }); onClose(); }}>{w.done}</button>
        </div>
      </div>
    </div>
  );
}

/** The player's face, or an empty frame that asks for one. */
export function OwnFace({ code, mood, size }: { code: string; mood?: Mood; size: number }): ReactNode {
  if (decode(code)) return <Face who={code} mood={mood} size={size} />;
  return <span className="face no-face" style={{ width: FACE_SIZE * size, height: FACE_SIZE * size, fontSize: FACE_SIZE * size * 0.8 }} aria-hidden>?</span>;
}
