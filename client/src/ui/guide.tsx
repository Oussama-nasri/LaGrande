// The guided first game: a coach strip with one line at a time, and the two
// endings, which lead straight to a first quick match.
import type { Controller, Snapshot } from "../game/controller";
import { t } from "../i18n";
import { cardImage } from "../table/cardArt";
import { StrengthLine, Tip } from "./aids";
import { Spark } from "./icons";
import { ChallengeCard, Stars } from "./owl";
import { Sticker } from "./stickers";

export function Guide({ controller, snap }: { controller: Controller; snap: Snapshot }) {
  const guide = snap.guide!;
  const over = guide.stage === "won" || guide.stage === "stuck";
  return (
    <>
      <header className="topbar lesson-bar">
        <div className="topbar-left"><span className="wordmark">LA <em>GRANDE</em></span></div>
        <div className="topbar-center"><span className="contract-name">{t("game.kill_the_king.name")}</span></div>
        <nav className="topbar-right">
          <button className="chip" onClick={() => controller.toMenu()}>{t("guide.leave")}</button>
        </nav>
      </header>

      {!over && (
        <div className={`coach guide-coach ${guide.stage === "intro" || guide.now ? "success" : ""}`} role="status" aria-live="polite">
          <img className="mini-card mark" src={cardImage("KH")} alt="K♥" draggable={false} />
          <div className="coach-main" key={guide.tip}>
            <p className="coach-text"><Tip text={guide.tip} /></p>
          </div>
          <div className="coach-actions">
            {guide.stage === "intro" && (
              <button className="btn primary" autoFocus onClick={() => controller.guideGo()}>{t("guide.go")}</button>
            )}
          </div>
        </div>
      )}

      {!over && guide.stage !== "intro" && snap.line && <StrengthLine line={snap.line} snap={snap} />}

      {over && (
        <div className="scrim">
          <div className={`panel guide-end ${guide.stage}`} role="dialog" aria-label={t("end.aria")}>
            <div className="guide-art">
              <img src={cardImage("KH")} alt="K♥" draggable={false} />
              <Sticker id={guide.stage === "won" ? "king" : "potato"} size={4} />
            </div>
            <h2>{guide.stage === "won" ? t("guide.won", guide.victim) : t("guide.stuck")}</h2>
            <p>{guide.stage === "won" ? t("guide.wonBody") : t("guide.stuckBody")}</p>
            {snap.coach.proven.length > 0 && (
              <p className="guide-stars"><Stars coach={snap.coach} done={snap.lessonsDone} /> {t("guide.stars", snap.coach.proven.length)}</p>
            )}
            <div className="guide-actions">
              <button className={`btn big ${guide.stage === "won" ? "primary" : ""}`} onClick={() => controller.playAfterGuide()}>
                {t("menu.quick")}
                <small>{t("menu.quickNote")}</small>
              </button>
              <button className={`btn ${guide.stage === "won" ? "" : "primary"}`} onClick={() => void controller.startGuide()}>{t("guide.again")}</button>
              <button className="link-btn" onClick={() => controller.toMenu()}>{t("bar.menu")}</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

/** The first screen for somebody new: one promise, one button. */
export function Welcome({ controller, snap }: { controller: Controller; snap: Snapshot }) {
  return (
    <div className="welcome-play">
      {snap.challenge && <ChallengeCard controller={controller} snap={snap} fresh />}
      {!snap.challenge && (
        <button className="btn primary welcome-btn" disabled={!snap.ready} onClick={() => controller.openSetup("cards")}>
          {snap.ready ? t("menu.play") : t("menu.loading")}
        </button>
      )}
      <p className="welcome-note"><Spark size={8} /> {t("welcome.note")} <Spark size={8} /></p>
      <button className="link-btn" onClick={() => controller.openSetup("menu")}>{t("welcome.known")}</button>
    </div>
  );
}
