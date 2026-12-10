import type { Controller, Difficulty, Snapshot, Speed } from "../game/controller";
import { play } from "../audio/sound";
import { Spark } from "./icons";
import { LanguagePicker, PixelSlider } from "./modals";
import { playerName, t } from "../i18n";
import { Rich } from "../i18n/Rich";

const DIFFICULTIES: { id: Difficulty; stars: number; tone: string }[] = [
  { id: "easy", stars: 1, tone: "cyan" },
  { id: "medium", stars: 2, tone: "gold" },
  { id: "hard", stars: 3, tone: "crimson" },
];
const SPEEDS: Speed[] = ["slow", "normal", "fast"];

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
  const mediumNote = snap.modelLoaded ? t("diff.medium.note") : t("diff.medium.fallback");
  return (
    <div className="menu">
      <section className="menu-hero">
        <div className="hero-kicker">
          <Spark size={10} /> {t("menu.kicker")} <Spark size={10} />
        </div>
        {/* The name is a Latin wordmark in every language. */}
        <h1 className="title" dir="ltr">
          <Wobble text="LA" className="title-small" />
          <Wobble text="GRANDE" className="title-big" />
        </h1>
        <p className="tagline">
          {t("menu.tagline1")}
          <br />
          <Rich text={t("menu.tagline2")} />
        </p>
      </section>

      <section className="menu-panel panel" aria-label={t("menu.newMatch")}>
        <div className="panel-title">{t("menu.newMatch")}</div>

        <label className="field">
          <span className="label">{t("menu.name")}</span>
          <input value={s.name} maxLength={14} onChange={(e) => controller.updateSettings({ name: e.target.value })} placeholder={playerName("")} dir="auto" />
        </label>

        <div className="field">
          <span className="label">{t("menu.opponents")}</span>
          <div className="rank-list" role="radiogroup" aria-label={t("menu.difficulty")}>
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
                <span className="rank-name">{t(`diff.${d.id}`)}</span>
                <span className="rank-stars">
                  {Array.from({ length: 3 }, (_, i) => (
                    <Spark key={i} size={10} dim={i >= d.stars} />
                  ))}
                </span>
                <span className="rank-note">{d.id === "medium" ? mediumNote : t(`diff.${d.id}.note` as "diff.easy.note")}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="field">
          <span className="label">{t("menu.speed")}</span>
          <div className="segmented" role="radiogroup" aria-label={t("menu.speed")}>
            {SPEEDS.map((sp) => (
              <button
                key={sp}
                role="radio"
                aria-checked={s.speed === sp}
                className={s.speed === sp ? "on" : ""}
                onClick={() => {
                  play("click");
                  controller.updateSettings({ speed: sp });
                }}
              >
                {t(`speed.${sp}`)}
              </button>
            ))}
          </div>
        </div>

        <div className="field">
          <PixelSlider controller={controller} value={s.pixel} />
        </div>

        <div className="field">
          <LanguagePicker controller={controller} value={s.lang} />
        </div>

        <div className="menu-actions">
          <button className="btn primary big" disabled={!snap.ready} onClick={() => { play("click"); controller.newMatch(); }}>
            {snap.ready ? t("menu.play") : t("menu.loading")}
          </button>
          <button className="btn blue online-btn" disabled={!snap.ready} onClick={() => { play("click"); controller.openOnline(); }}>
            {t("online.menu")}
          </button>
          {snap.hasSave && (
            <button className="btn blue half" disabled={!snap.ready} onClick={() => { play("click"); controller.resume(); }}>
              {t("menu.continue")}
            </button>
          )}
          <button className={`btn learn-btn${snap.hasSave ? " half" : ""}${snap.lessonsDone.length === 0 && !snap.hasSave ? " fresh" : ""}`} onClick={() => { play("click"); controller.openLearn(); }}>
            {t("menu.learn")}
            {snap.lessonsDone.length === 0 && !snap.hasSave && <span className="new-tag">{t("menu.newHere")}</span>}
          </button>
          <button className="btn half" onClick={onRules}>{t("menu.rules")}</button>
          <button className="btn half stats-btn" onClick={() => controller.openStats()}>
            {t("menu.stats")}
            {Object.keys(snap.stats.unlocked).length > 0 && <span className="stats-count">{Object.keys(snap.stats.unlocked).length}<Spark size={5} /></span>}
          </button>
        </div>
      </section>
    </div>
  );
}
