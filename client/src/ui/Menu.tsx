import type { Controller, Difficulty, Snapshot, Speed } from "../game/controller";
import { play } from "../audio/sound";
import { Spark } from "./icons";

const DIFFICULTIES: { id: Difficulty; label: string; stars: number; note: string }[] = [
  { id: "easy", label: "Apprentice", stars: 1, note: "Plays by simple rules" },
  { id: "medium", label: "Navigator", stars: 2, note: "A trained neural network" },
  { id: "hard", label: "Astronomer", stars: 3, note: "Searches thousands of futures" },
];
const SPEEDS: { id: Speed; label: string }[] = [
  { id: "slow", label: "Adagio" },
  { id: "normal", label: "Andante" },
  { id: "fast", label: "Allegro" },
];

/** An orrery: rings and planets turning slowly behind the title. */
function Orrery() {
  return (
    <svg className="orrery" viewBox="-200 -200 400 400" aria-hidden>
      <circle r="196" className="o-ring faint" />
      <circle r="150" className="o-ring dashed" />
      <circle r="104" className="o-ring" />
      <g className="o-spin slow">
        <circle r="150" className="o-ring none" />
        <circle cx="150" cy="0" r="5" className="o-planet" />
        <circle cx="150" cy="0" r="11" className="o-ring" />
      </g>
      <g className="o-spin mid">
        <circle cx="0" cy="-104" r="3.5" className="o-planet" />
      </g>
      <g className="o-spin fast rev">
        <circle cx="-196" cy="0" r="2.5" className="o-planet dim" />
      </g>
      {Array.from({ length: 72 }, (_, i) => {
        const a = (i / 72) * Math.PI * 2;
        const r1 = 186, r2 = i % 6 === 0 ? 176 : 182;
        return <line key={i} x1={Math.cos(a) * r1} y1={Math.sin(a) * r1} x2={Math.cos(a) * r2} y2={Math.sin(a) * r2} className="o-tick" />;
      })}
    </svg>
  );
}

export function Menu({ controller, snap, onRules }: { controller: Controller; snap: Snapshot; onRules: () => void }) {
  const s = snap.settings;
  const mediumNote = snap.modelLoaded ? "A trained neural network" : "Searches the sky (no network found)";
  return (
    <div className="menu">
      <section className="menu-hero">
        <Orrery />
        <div className="hero-text">
          <div className="eyebrow">An observatory of cards · four players</div>
          <h1 className="title">
            La <em>Grande</em>
          </h1>
          <p className="tagline">
            Eight games under four masters, thirty-two deals in all.
            <br />
            Collect as little of the sky as you can.
          </p>
        </div>
      </section>

      <section className="menu-log" aria-label="New match">
        <div className="log-head">
          <span>Log of observation</span>
          <span className="log-no">Nº {String(new Date().getDate()).padStart(2, "0")}·{String(new Date().getMonth() + 1).padStart(2, "0")}</span>
        </div>

        <label className="log-field">
          <span className="label">Observer</span>
          <input value={s.name} maxLength={14} onChange={(e) => controller.updateSettings({ name: e.target.value })} placeholder="You" />
        </label>

        <div className="log-field">
          <span className="label">Company at the table</span>
          <div className="rank-list" role="radiogroup" aria-label="Difficulty">
            {DIFFICULTIES.map((d) => (
              <button
                key={d.id}
                role="radio"
                aria-checked={s.difficulty === d.id}
                className={`rank ${s.difficulty === d.id ? "on" : ""}`}
                onClick={() => {
                  play("click");
                  controller.updateSettings({ difficulty: d.id });
                }}
              >
                <span className="rank-stars">
                  {Array.from({ length: 3 }, (_, i) => (
                    <span key={i} className={i < d.stars ? "lit" : ""}>
                      <Spark size={11} />
                    </span>
                  ))}
                </span>
                <span className="rank-name">{d.label}</span>
                <span className="rank-note">{d.id === "medium" ? mediumNote : d.note}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="log-field">
          <span className="label">Tempo</span>
          <div className="tempo" role="radiogroup" aria-label="Speed">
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

        <div className="menu-actions">
          <button className="btn primary" disabled={!snap.ready} onClick={() => { play("click"); controller.newMatch(); }}>
            {snap.ready ? "Open the sky" : "Aligning the instruments…"}
          </button>
          {snap.hasSave && (
            <button className="btn" disabled={!snap.ready} onClick={() => { play("click"); controller.resume(); }}>
              Resume the match
            </button>
          )}
          <button className="link" onClick={onRules}>How to play</button>
        </div>
      </section>
    </div>
  );
}
