import { useEffect, useState, useSyncExternalStore } from "react";
import type { Controller } from "../game/controller";
import { CONTRACT_SHORT } from "../game/cards";
import { Menu } from "./Menu";
import { Spark } from "./icons";
import { ContractPicker, DealResultPanel, MasterGames, MatchEndPanel } from "./panels";
import { LastTrickModal, RulesModal, ScoreSheet, SettingsModal } from "./modals";
import { Coach, LearnScreen, LessonBar } from "./learn";
import { StatsScreen, UnlockToast } from "./stats";
import { play } from "../audio/sound";

type Modal = "scores" | "rules" | "settings" | null;

export function App({ controller }: { controller: Controller }) {
  const snap = useSyncExternalStore(controller.subscribe, controller.getSnapshot);
  const [modal, setModal] = useState<Modal>(null);
  /** The top bar's folded menu, on screens too narrow for every button. */
  const [more, setMore] = useState(false);

  // Keyboard: H hint, S scores, R rules, Esc closes, Enter continues.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return;
      if (e.key === "Escape") {
        setModal(null);
        controller.closeTrick();
      }
      if (snap.screen === "lesson") {
        if (e.key === "h" || e.key === "H") controller.lessonHint();
        if (e.key === "Enter" && snap.lesson?.status === "success") controller.lessonNext();
        if ((e.key === "p" || e.key === "P") && snap.passing) controller.pass();
        return;
      }
      if (snap.screen !== "game") return;
      if (e.key === "h" || e.key === "H") controller.hint();
      if (e.key === "s" || e.key === "S") setModal((m) => (m === "scores" ? null : "scores"));
      if (e.key === "r" || e.key === "R") setModal((m) => (m === "rules" ? null : "rules"));
      if (e.key === "Enter" && snap.dealResult) controller.continueDeal();
      if ((e.key === "p" || e.key === "P") && snap.passing) controller.pass();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [controller, snap.screen, snap.dealResult, snap.passing, snap.lesson?.status]);

  // A tap anywhere outside the folded menu closes it.
  useEffect(() => {
    if (!more) return;
    const close = (e: PointerEvent) => {
      if (!(e.target as Element).closest?.(".topbar-right")) setMore(false);
    };
    window.addEventListener("pointerdown", close);
    return () => window.removeEventListener("pointerdown", close);
  }, [more]);

  const open = (m: Modal) => {
    play("click");
    setMore(false);
    setModal(m);
  };

  if (snap.error) {
    return (
      <div className="screen-center">
        <div className="panel error-panel">
          <h2>The instruments could not be aligned</h2>
          <p>{snap.error}</p>
          <p className="muted">Build the engine with <code>npm run engine</code>, then reload.</p>
        </div>
      </div>
    );
  }

  const view = snap.state?.view;
  const contract = snap.contracts.find((c) => c.id === view?.contract);
  const masterName = view ? (view.master === 0 ? "You" : snap.names[view.master]) : "";

  return (
    <>
      {snap.screen === "menu" && <Menu controller={controller} snap={snap} onRules={() => open("rules")} />}

      {snap.screen === "learn" && <LearnScreen controller={controller} snap={snap} />}

      {snap.screen === "stats" && <StatsScreen controller={controller} snap={snap} />}

      {snap.screen === "lesson" && snap.lesson && (
        <>
          <LessonBar controller={controller} lesson={snap.lesson} />
          <Coach controller={controller} lesson={snap.lesson} />
          {snap.viewingTrick && <LastTrickModal snap={snap} trick={snap.viewingTrick} onClose={() => controller.closeTrick()} />}
          {snap.lesson.choosing && (
            <ContractPicker snap={snap} remaining={snap.lesson.choosing} onChoose={(c) => controller.lessonChoose(c)} />
          )}
          {snap.passing && snap.lesson.status === "playing" && (
            <div className="pass-dock panel">
              <span>{snap.passing === "must" ? "No card fits a row" : "Only an ace fits: play it, or hold it back"}</span>
              <button className="btn primary" onClick={() => controller.pass()}>Pass <kbd>P</kbd></button>
            </div>
          )}
          {snap.banner && (
            <div className="banner" key={snap.banner.id}>
              <div className="banner-title">{snap.banner.title}</div>
              {snap.banner.sub && <div className="banner-sub">{snap.banner.sub}</div>}
            </div>
          )}
        </>
      )}

      {snap.screen === "game" && view && (
        <>
          <header className="topbar">
            <div className="topbar-left">
              <span className="wordmark">LA <em>GRANDE</em></span>
              <span className="deal-count">
                Deal <b>{Math.min(view.deals_played + (view.phase === "finished" ? 0 : 1), 32)}</b> / 32
                <span className="sep">·</span>
                Master <b>{masterName}</b> · game {Math.min(9 - view.remaining.length, 8)} / 8
              </span>
            </div>
            <div className="topbar-center">
              {snap.drawing ? (
                <span className="contract-rule">Draw for the first master</span>
              ) : contract && view.phase === "playing" ? (
                <>
                  <span className="contract-name">{contract.name}</span>
                  <span className="contract-rule">{CONTRACT_SHORT[contract.id]}</span>
                </>
              ) : view.phase === "choosing_contract" ? (
                <span className="contract-rule">{view.master === 0 ? "Your choice of game" : `${masterName} is choosing a game…`}</span>
              ) : null}
            </div>
            <nav className="topbar-right">
              <button className="chip hot" onClick={() => controller.hint()} disabled={snap.busy || snap.state?.current_player !== 0} title="Hint (H)">
                Hint
              </button>
              <button className="chip icon bar-more" onClick={() => setMore((m) => !m)} aria-expanded={more} aria-label="More">
                <Burger />
              </button>
              <div className={`bar-buttons${more ? " open" : ""}`}>
                <button className="chip" onClick={() => open("scores")} title="Score sheet (S)">Scores</button>
                <button className="chip" onClick={() => open("rules")} title="Rules (R)">Rules</button>
                <button className="chip icon" onClick={() => controller.updateSettings({ muted: !snap.settings.muted })} title={snap.settings.muted ? "Unmute" : "Mute"} aria-label="Toggle sound">
                  {snap.settings.muted ? <SpeakerOff /> : <SpeakerOn />}
                  <span className="bar-label">{snap.settings.muted ? "Sound off" : "Sound on"}</span>
                </button>
                <button className="chip icon" onClick={() => open("settings")} title="Settings" aria-label="Settings">
                  <Gear />
                  <span className="bar-label">Settings</span>
                </button>
                <button className="chip" onClick={() => { setMore(false); controller.toMenu(); }}>Menu</button>
              </div>
            </nav>
          </header>

          {snap.viewingTrick && <LastTrickModal snap={snap} trick={snap.viewingTrick} onClose={() => controller.closeTrick()} />}

          {!snap.choosing && !snap.drawing && <MasterGames snap={snap} />}

          {snap.choosing && <ContractPicker snap={snap} onChoose={(c) => controller.chooseContract(c)} />}

          {snap.passing && (
            <div className="pass-dock panel">
              <span>{snap.passing === "must" ? "No card fits a row" : "Only an ace fits: play it, or hold it back"}</span>
              <button className="btn primary" onClick={() => controller.pass()}>Pass <kbd>P</kbd></button>
            </div>
          )}

          {snap.banner && (
            <div className="banner" key={snap.banner.id}>
              <div className="banner-title">{snap.banner.title}</div>
              {snap.banner.sub && <div className="banner-sub">{snap.banner.sub}</div>}
            </div>
          )}

          {snap.dealResult && !snap.matchEnd && (
            <DealResultPanel snap={snap} result={snap.dealResult} onContinue={() => controller.continueDeal()} />
          )}
          {snap.matchEnd && (
            <MatchEndPanel
              snap={snap}
              onAgain={() => controller.newMatch()}
              onMenu={() => controller.toMenu()}
              onScores={() => open("scores")}
              onStats={() => controller.openStats()}
            />
          )}
        </>
      )}

      {snap.notice && (snap.screen === "game" || snap.screen === "lesson") && (
        <div className="notice" key={snap.notice.id} role="status" style={{ animationDuration: `${snap.notice.duration}ms` }}>
          <Spark size={10} /> {snap.notice.text} <Spark size={10} />
        </div>
      )}

      {snap.unlock && <UnlockToast key={snap.unlock.id} id={snap.unlock.achievement} duration={snap.unlock.duration} />}

      {snap.toast && (
        <div className="toast" key={snap.toast.id} role="status">
          {snap.toast.text}
        </div>
      )}

      {modal === "scores" && <ScoreSheet controller={controller} snap={snap} onClose={() => setModal(null)} />}
      {modal === "rules" && <RulesModal snap={snap} onClose={() => setModal(null)} />}
      {modal === "settings" && <SettingsModal controller={controller} snap={snap} onClose={() => setModal(null)} />}
    </>
  );
}

const SpeakerOn = () => (
  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
    <path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor" stroke="none" />
    <path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12" />
  </svg>
);
const SpeakerOff = () => (
  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
    <path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor" stroke="none" />
    <path d="M17 9l5 6M22 9l-5 6" />
  </svg>
);
const Burger = () => (
  <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" shapeRendering="crispEdges">
    <rect x="3" y="5" width="18" height="3" />
    <rect x="3" y="10.5" width="18" height="3" />
    <rect x="3" y="16" width="18" height="3" />
  </svg>
);
const Gear = () => (
  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.7">
    <circle cx="12" cy="12" r="3.2" />
    <path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1" strokeLinecap="round" />
  </svg>
);
