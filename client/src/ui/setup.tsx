// "Make it yours": where a player picks a name, a face and how the game feels.
// Somebody new meets it after part I of the introduction, once they have played
// a little; whoever knows the game, straight from the first screen. Every choice has a
// good default, so one tap on the gold button is enough.
import { useEffect, useState, type CSSProperties } from "react";
import type { Help } from "../game/aids";
import { SPEED, type Controller, type Snapshot, type Speed } from "../game/controller";
import { play } from "../audio/sound";
import { playerName, t } from "../i18n";
import { faceWords } from "../i18n/face";
import { setupWords } from "../i18n/setup";
import { cardImage } from "../table/cardArt";
import { decode, encode, randomLook } from "./avatar";
import { OwnFace } from "./facemaker";
import { PixelSlider } from "./modals";

const SPEEDS: Speed[] = ["slow", "normal", "fast"];
const HELPS: Help[] = ["full", "light", "off"];

/** One round, dealt again and again; the 10 takes it. */
const ROUND = ["8S", "JS", "10S", "9S"];
const WINNER = 2;

/** The round played at a speed, with the pauses the real table makes. */
function SpeedDemo({ speed, sound }: { speed: Speed; sound: boolean }) {
  const [step, setStep] = useState(0);
  const pace = SPEED[speed];
  const taken = step > ROUND.length;
  useEffect(() => {
    const wait = step < ROUND.length ? pace.bot + 300 * pace.table : taken ? 900 * pace.table : pace.trick;
    const id = window.setTimeout(() => setStep(taken ? 0 : step + 1), wait);
    return () => window.clearTimeout(id);
  }, [step, pace, taken]);
  // Only the round that follows a tap is heard.
  const [loud, setLoud] = useState(sound);
  useEffect(() => {
    if (!loud) return;
    if (step > 0 && !taken) play("play", { rate: 1 + 0.07 * (step - 1) });
    if (taken) {
      play("collect");
      setLoud(false);
    }
  }, [step]);
  return (
    <div className={`speed-demo${taken ? " taken" : ""}`} dir="ltr" style={{ "--t": `${0.36 * pace.table}s` } as CSSProperties} aria-hidden>
      {ROUND.map((c, i) => (
        <span key={c} className={`${i < step ? "in" : ""}${i === WINNER && step >= ROUND.length ? " won" : ""}`} style={{ "--to": WINNER - i } as CSSProperties}>
          <img src={cardImage(c)} alt="" draggable={false} />
        </span>
      ))}
    </div>
  );
}

/** A row of choices, with a line that says what the chosen one does. */
function Choice<T extends string>({ label, options, value, name, note, onPick }: { label: string; options: T[]; value: T; name: (o: T) => string; note: string; onPick: (o: T) => void }) {
  return (
    <>
      <div className="segmented" role="radiogroup" aria-label={label}>
        {options.map((o) => (
          <button key={o} type="button" role="radio" aria-checked={value === o} className={value === o ? "on" : ""} onClick={() => onPick(o)}>{name(o)}</button>
        ))}
      </div>
      <p className="setup-note" aria-live="polite">{note}</p>
    </>
  );
}

export function Setup({ controller, snap, onFace }: { controller: Controller; snap: Snapshot; onFace: () => void }) {
  const s = snap.settings;
  const w = setupWords();
  const face = faceWords();
  const made = !!decode(s.face);
  // Each tap on a speed starts the demo again, with its sounds.
  const [taps, setTaps] = useState(0);
  return (
    <div className="setup-screen">
      <form
        className="panel setup-panel"
        aria-label={w.title}
        onSubmit={(e) => {
          e.preventDefault();
          controller.setupDone();
        }}
      >
        <div className="panel-title">{w.title}</div>
        <p className="setup-intro">{w.intro}</p>

        <div className="setup-grid">
          <section className="setup-me">
            <button type="button" className="face-btn" onClick={onFace} aria-label={made ? face.edit : face.make}>
              <OwnFace code={s.face} size={4} />
            </button>
            <div>
              <label className="field">
                <span className="label">{t("menu.name")}</span>
                <input value={s.name} maxLength={14} onChange={(e) => controller.updateSettings({ name: e.target.value })} onKeyDown={(e) => {
                  // Enter keeps the name; it does not skip the rest of the screen.
                  if (e.key !== "Enter") return;
                  e.preventDefault();
                  e.currentTarget.blur();
                }} placeholder={playerName("")} autoComplete="off" spellCheck={false} dir="auto" />
              </label>
              <div className="setup-face">
                <button type="button" className="btn" onClick={onFace}>{made ? face.edit : face.make}</button>
                <button type="button" className="btn" onClick={() => { play("pass", { rate: 1.3 }); controller.updateSettings({ face: encode(randomLook()) }); }}>{face.surprise}</button>
              </div>
            </div>
          </section>

          <section className="setup-speed">
            <h3>{w.speed}</h3>
            <SpeedDemo key={`${s.speed}${taps}`} speed={s.speed} sound={taps > 0} />
            <Choice label={w.speed} options={SPEEDS} value={s.speed} name={(o) => t(`speed.${o}`)} note={w.speeds[s.speed]} onPick={(speed) => { setTaps((n) => n + 1); controller.updateSettings({ speed }); }} />
          </section>

          {/* Newcomers start with all the help; only those who know the game are asked. */}
          {snap.setupFor === "menu" && (
            <section>
              <h3>{t("help.label")}</h3>
              <Choice label={t("help.label")} options={HELPS} value={s.help} name={(o) => t(`help.${o}` as "help.full")} note={w.helps[s.help]} onPick={(help) => { play("click"); controller.updateSettings({ help }); }} />
            </section>
          )}

          <section className="setup-feel">
            <label className="setting">
              <span>{t("settings.music")}</span>
              <input type="range" min={0} max={1} step={0.05} value={s.music} onChange={(e) => controller.updateSettings({ music: Number(e.target.value) })} />
            </label>
            <PixelSlider controller={controller} value={s.pixel} />
            <div className="setup-checks">
              <label>
                <input type="checkbox" checked={!s.muted} onChange={(e) => { controller.updateSettings({ muted: !e.target.checked }); play("click"); }} />
                {t("settings.sound")}
              </label>
              <label>
                <input type="checkbox" checked={s.talk} onChange={(e) => { controller.updateSettings({ talk: e.target.checked }); play("click"); }} />
                {t("talk.label")}
              </label>
            </div>
          </section>
        </div>

        <div className="setup-actions">
          <button type="submit" className="btn primary big">{snap.setupFor === "menu" ? w.menu : w.on}</button>
          <button type="button" className="link-btn" onClick={() => controller.setupBack()}>{t("online.back")}</button>
        </div>
      </form>
    </div>
  );
}
