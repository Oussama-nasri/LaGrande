import type { Controller, Difficulty, Snapshot } from "../game/controller";
import { play } from "../audio/sound";
import { Letter, Spark } from "./icons";
import { LanguagePicker } from "./modals";
import { Welcome } from "./guide";
import { t } from "../i18n";
import { OwlOffer } from "./owl";
import { Rich } from "../i18n/Rich";
import { Seats } from "./rivals";
import { useEffect, useState } from "react";
import { PoisonThrow } from "./opening";
import { VERSION, readNews, unreadNews } from "../game/releases";
import { canSend } from "../game/feedback";
import { feedbackWords } from "../i18n/feedback";
import { newsWords } from "../i18n/news";
import { Release } from "./release";

const DIFFICULTIES: { id: Difficulty; stars: number; tone: string }[] = [
  { id: "easy", stars: 1, tone: "cyan" },
  { id: "medium", stars: 2, tone: "gold" },
  { id: "hard", stars: 3, tone: "crimson" },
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

export function Menu({ controller, snap, onRules, onIntro, onSettings, onFace, onNews, onFeedback }: { controller: Controller; snap: Snapshot; onRules: () => void; onIntro: () => void; onSettings: () => void; onFace: () => void; onNews: () => void; onFeedback: () => void }) {
  const s = snap.settings;
  const fresh = controller.newcomer;
  /** Somebody new has passed the poison: the way on lights up. */
  const [thrown, setThrown] = useState(false);
  // To somebody new, everything is new: they hear about the next version.
  useEffect(() => {
    if (fresh) readNews();
  }, [fresh]);
  const unlocked = Object.keys(snap.stats.unlocked).length;
  const note = s.difficulty === "medium" && !snap.modelLoaded ? t("diff.medium.fallback") : t(`diff.${s.difficulty}.note` as "diff.easy.note");
  return (
    <div className={`menu${fresh ? " fresh" : ""}`}>
      <section className="menu-hero">
        {!fresh && unreadNews() ? (
          <button type="button" className="hero-kicker news-flash" onClick={onNews}>
            <Spark size={10} /> <span>{newsWords().updated(VERSION)}</span> <Spark size={10} />
          </button>
        ) : (
          <div className="hero-kicker">
            <Spark size={10} /> {t("menu.kicker")} <Spark size={10} />
          </div>
        )}
        {/* The name is a Latin wordmark in every language. */}
        <h1 className="title" dir="ltr">
          <Wobble text="LA" className="title-small" />
          <Wobble text="GRANDE" className="title-big" />
          <Release className="stamp" onOpen={fresh ? undefined : onNews} />
        </h1>
        {fresh ? (
          <>
            <PoisonThrow snap={snap} onThrown={() => setThrown(true)} />
            <Welcome controller={controller} snap={snap} ready={thrown} />
            <LanguagePicker controller={controller} value={s.lang} />
          </>
        ) : (
          <p className="tagline">
            {t("menu.tagline1")}
            <br />
            <Rich text={t("menu.tagline2")} />
          </p>
        )}
        {!fresh && <Seats snap={snap} onFace={onFace} />}
      </section>

      {!fresh && (
        <section className="menu-panel panel" aria-label={t("menu.newMatch")}>
          <div className="panel-title">{t("menu.newMatch")}</div>

          <div className="menu-actions">
            {snap.hasSave && (
              <button className="btn blue" disabled={!snap.ready} onClick={() => { play("click"); controller.resume(); }}>
                {t("menu.continue")}
              </button>
            )}
            <button className="btn primary big play-btn" disabled={!snap.ready} onClick={() => { play("click"); void controller.newMatch(true); }}>
              {snap.ready ? t("menu.quick") : t("menu.loading")}
              <small>{t("menu.quickNote")}</small>
            </button>
            <button className="btn play-btn grand-btn" disabled={!snap.ready} onClick={() => { play("click"); void controller.newMatch(false); }}>
              {t("menu.grand")}
              <small>{t("menu.grandNote")}</small>
            </button>
            <button className="btn blue online-btn" disabled={!snap.ready} onClick={() => { play("click"); controller.openOnline(); }}>
              {t("online.menu")}
            </button>
          </div>

          {s.help !== "off" && <OwlOffer controller={controller} snap={snap} />}

          <div className="field rivals-field">
            <span className="label">{t("menu.difficulty")}</span>
            <div className="rank-row" role="radiogroup" aria-label={t("menu.difficulty")}>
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
                </button>
              ))}
            </div>
            <p className="rank-note">{note}</p>
          </div>

          <div className="menu-links">
            <button className="btn" onClick={onIntro}>{t("intro.title")}</button>
            <button className="btn" onClick={() => { play("click"); controller.openLearn(); }}>{t("menu.learn")}</button>
            <button className="btn" onClick={onRules}>{t("menu.rules")}</button>
            <button className="btn" onClick={() => controller.openStats()}>
              {t("menu.stats")}
              {unlocked > 0 && <span className="stats-count">{unlocked}<Spark size={5} /></span>}
            </button>
            <button className="btn" onClick={onSettings}>{t("bar.settings")}</button>
          </div>
          {snap.ready && canSend() && <button type="button" className="link-btn feedback-link" onClick={onFeedback}><Letter size={1.4} className="letter" /> {feedbackWords().title}</button>}
        </section>
      )}
    </div>
  );
}
