import type { Controller, Difficulty, Snapshot, Speed } from "../game/controller";
import { play } from "../audio/sound";
import { Spark } from "./icons";
import { PixelSlider } from "./modals";

const DIFFICULTIES: { id: Difficulty; label: string; stars: number; note: string; tone: string }[] = [
  { id: "easy", label: "Apprentice", stars: 1, note: "Plays by simple rules", tone: "cyan" },
  { id: "medium", label: "Navigator", stars: 2, note: "A trained neural network", tone: "gold" },
  { id: "hard", label: "Astronomer", stars: 3, note: "Searches thousands of futures", tone: "crimson" },
];
const SPEEDS: { id: Speed; label: string }[] = [
  { id: "slow", label: "Slow" },
  { id: "normal", label: "Normal" },
  { id: "fast", label: "Fast" },
];

/** Each letter bobs on its own, slightly out of step with its neighbours. */
function Wobble({ text, className }: { text: string; className?: string }) {
  return (
    <span className={className} aria-label={text}>
      {[...text].map((ch, i) => (
        <span key={i} className="wob" style={{ animationDelay: `${-i * 0.17}s` }} aria-hidden>
          {ch === " " ? " " : ch}
        </span>
      ))}
    </span>
  );
}

export function Menu({ controller, snap, onRules }: { controller: Controller; snap: Snapshot; onRules: () => void }) {
  const s = snap.settings;
  const mediumNote = snap.modelLoaded ? "A trained neural network" : "Search bots (no network found)";
  return (
    <div className="menu">
      <section className="menu-hero">
        <div className="hero-kicker">
          <Spark size={10} /> A card game for four under the night sky <Spark size={10} />
        </div>
        <h1 className="title">
          <Wobble text="LA" className="title-small" />
          <Wobble text="GRANDE" className="title-big" />
        </h1>
        <p className="tagline">
          8 games · 4 masters · 32 deals.
          <br />
          Take as <b>few</b> points as you can.
        </p>
      </section>

      <section className="menu-panel panel" aria-label="New match">
        <div className="panel-title">New match</div>

        <label className="field">
          <span className="label">Your name</span>
          <input value={s.name} maxLength={14} onChange={(e) => controller.updateSettings({ name: e.target.value })} placeholder="You" />
        </label>

        <div className="field">
          <span className="label">Opponents</span>
          <div className="rank-list" role="radiogroup" aria-label="Difficulty">
            {DIFFICULTIES.map((d) => (
              <button
                key={d.id}
                role="radio"
                aria-checked={s.difficulty === d.id}
                className={`rank tone-${d.tone} ${s.difficulty === d.id ? "on" : ""}`}
                onClick={() => {
                  play("click");
                  controller.updateSettings({ difficulty: d.id });
                }}
              >
                <span className="rank-name">{d.label}</span>
                <span className="rank-stars">
                  {Array.from({ length: 3 }, (_, i) => (
                    <Spark key={i} size={10} dim={i >= d.stars} />
                  ))}
                </span>
                <span className="rank-note">{d.id === "medium" ? mediumNote : d.note}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="field">
          <span className="label">Speed</span>
          <div className="segmented" role="radiogroup" aria-label="Speed">
            {SPEEDS.map((sp) => (
              <button
                key={sp.id}
                role="radio"
                aria-checked={s.speed === sp.id}
                className={s.speed === sp.id ? "on" : ""}
                onClick={() => {
                  play("click");
                  controller.updateSettings({ speed: sp.id });
                }}
              >
                {sp.label}
              </button>
            ))}
          </div>
        </div>

        <div className="field">
          <PixelSlider controller={controller} value={s.pixel} />
        </div>

        <div className="menu-actions">
          <button className="btn primary big" disabled={!snap.ready} onClick={() => { play("click"); controller.newMatch(); }}>
            {snap.ready ? "Play" : "Loading…"}
          </button>
          {snap.hasSave && (
            <button className="btn blue half" disabled={!snap.ready} onClick={() => { play("click"); controller.resume(); }}>
              Continue
            </button>
          )}
          <button className={`btn learn-btn${snap.hasSave ? " half" : ""}${snap.lessonsDone.length === 0 && !snap.hasSave ? " fresh" : ""}`} onClick={() => { play("click"); controller.openLearn(); }}>
            Learn to play
            {snap.lessonsDone.length === 0 && !snap.hasSave && <span className="new-tag">New? Start here</span>}
          </button>
          <button className="btn half" onClick={onRules}>Rules</button>
          <button className="btn half stats-btn" onClick={() => controller.openStats()}>
            Stats
            {Object.keys(snap.stats.unlocked).length > 0 && <span className="stats-count">{Object.keys(snap.stats.unlocked).length}<Spark size={5} /></span>}
          </button>
        </div>
      </section>
    </div>
  );
}
