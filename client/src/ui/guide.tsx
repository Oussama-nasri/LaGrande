// A guided deal of the introduction: a coach strip with one line at a time,
// the points counted on the plates as they fall, and at the end the score:
// who took what, and what it cost.
import type { Controller, Snapshot } from "../game/controller";
import { Characters } from "../game/rivals";
import { cardLabel } from "../game/cards";
import { gameName, t } from "../i18n";
import { fill, trialWords } from "../i18n/journey";
import { cardImage } from "../table/cardArt";
import { StrengthLine, Tip } from "./aids";
import { Face } from "./faces";
import { GameSigil, Spark } from "./icons";
import { GAMES, Price } from "./journey";

export function Guide({ controller, snap }: { controller: Controller; snap: Snapshot }) {
  const guide = snap.guide!;
  const w = trialWords();
  const over = guide.stage === "over";
  const king = guide.contract === "kill_the_king";
  return (
    <>
      <header className="topbar lesson-bar">
        <div className="topbar-left"><span className="wordmark">LA <em>GRANDE</em></span></div>
        <div className="topbar-center">
          <span className="contract-name">{gameName(guide.contract)}</span>
          <span className="trial-count">{fill(w.game, { n: guide.game + 1 })}</span>
        </div>
        <nav className="topbar-right">
          <button className="chip" onClick={() => controller.trialLeave()}>{t("guide.leave")}</button>
        </nav>
      </header>

      {!over && (
        <div className={`coach guide-coach ${guide.stage === "intro" || guide.now ? "success" : ""}`} role="status" aria-live="polite">
          {king ? <img className="mini-card mark" src={cardImage("KH")} alt="K♥" draggable={false} /> : <span className="trial-sigil"><GameSigil id={guide.contract} size={2} /></span>}
          <div className="coach-main" key={guide.tip}>
            <p className="coach-text"><Tip text={guide.tip} /></p>
            {guide.stage === "intro" && <Price game={guide.contract} />}
          </div>
          <div className="coach-actions">
            {guide.stage === "intro" && (
              <button className="btn primary" autoFocus onClick={() => controller.guideGo()}>{t("guide.go")}</button>
            )}
          </div>
        </div>
      )}

      {!over && guide.stage !== "intro" && snap.line && <StrengthLine line={snap.line} snap={snap} />}

      {over && <TrialScore controller={controller} snap={snap} />}
    </>
  );
}

const signed = (p: number) => (p > 0 ? `+${p}` : p < 0 ? `−${-p}` : "0");

/** The deal is over: each player, what they took, and what it cost. */
function TrialScore({ controller, snap }: { controller: Controller; snap: Snapshot }) {
  const guide = snap.guide!;
  const w = trialWords();
  const points = guide.points ?? [0, 0, 0, 0];
  const faces = controller.faces;
  const best = Math.min(...points) === points[snap.me];
  const next = GAMES[guide.game + 1];
  const label = next ? fill(w.next, { game: gameName(next.game) }) : guide.again ? t("intro.done") : w.first;
  const took = (seat: number) => {
    const x = guide.took[seat];
    if (x.place !== null) return t("ordinal", x.place + 1);
    if (!x.tricks) return w.nothing;
    const tricks = x.tricks === 1 ? w.trick1 : fill(w.tricksN, { n: x.tricks });
    return [tricks, ...x.cards.map(cardLabel)].join(" · ");
  };
  return (
    <div className="scrim">
      <div className={`panel trial-end${best ? " best" : ""}`} role="dialog" aria-label={gameName(guide.contract)}>
        <div className="eyebrow">{fill(w.game, { n: guide.game + 1 })}</div>
        <h2><GameSigil id={guide.contract} size={2} /> {gameName(guide.contract)}</h2>
        <p className="trial-verdict"><Spark size={10} /> {best ? w.best : w.over} <Spark size={10} /></p>
        <table className="trial-score">
          <tbody>
            {[0, 1, 2, 3].map((seat) => (
              <tr key={seat} className={seat === snap.me ? "me" : ""}>
                <td className="who">
                  {faces[seat] !== null && <Face who={faces[seat]} mood={Characters.dealMood(points, seat)} size={1.5} />}
                  <span dir="auto">{snap.names[seat]}</span>
                  {seat === guide.master && <span className="tag">{t("result.masterTag")}</span>}
                </td>
                <td className="took" dir="auto">{took(seat)}</td>
                <td className={`pts ${points[seat] > 0 ? "bad" : points[seat] < 0 ? "good" : "zero"}`} dir="ltr">{signed(points[seat])}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <Price game={guide.contract} />
        <div className="trial-actions">
          <button className="btn primary big" autoFocus onClick={() => controller.trialNext()}>{label}</button>
          <button className="btn" onClick={() => controller.trialAgain()}>{w.again}</button>
          <button className="link-btn" onClick={() => controller.trialLeave()}>{w.back}</button>
        </div>
      </div>
    </div>
  );
}

/** The first screen for somebody new: one promise, one button. `ready`: the poison
 * has been passed, and the button calls louder. */
export function Welcome({ controller, snap, ready }: { controller: Controller; snap: Snapshot; ready?: boolean }) {
  return (
    <div className="welcome-play">
      <button className={`btn primary welcome-btn${ready ? " ready" : ""}`} disabled={!snap.ready} onClick={() => controller.openSetup("cards")}>
        {snap.ready ? t("menu.play") : t("menu.loading")}
      </button>
      <p className="welcome-note"><Spark size={8} /> {t("welcome.note")} <Spark size={8} /></p>
      <button className="link-btn" onClick={() => controller.openSetup("menu")}>{t("welcome.known")}</button>
    </div>
  );
}
