import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import type { Banner, Controller } from "../game/controller";
import { gameName, gameShort, t } from "../i18n";
import { Rich, Words } from "../i18n/Rich";
import { Menu } from "./Menu";
import { GameSigil, Spark } from "./icons";
import { FeedbackModal } from "./feedback";
import { NewsModal, Release } from "./release";
import { ContractPicker, DealResultPanel, MasterGames, MatchEndPanel } from "./panels";
import { LastTrickModal, RulesModal, ScoreSheet, SettingsModal } from "./modals";
import { Coach, LearnScreen, LessonBar } from "./learn";
import { StatsScreen, UnlockToast } from "./stats";
import { OnlineDock, OnlineScreen } from "./online";
import { Guide } from "./guide";
import { GameIntro, StrengthLine } from "./aids";
import { Setup } from "./setup";
import { Warmup } from "./warmup";
import { Story } from "./story";
import { SpeechBubble } from "./rivals";
import { ReactionPicker } from "./react";
import { ChatButton, ChatPanel } from "./chat";
import { FaceMaker } from "./facemaker";
import { Face } from "./faces";
import { play } from "../audio/sound";
import { music } from "../audio/music";

type Modal = "scores" | "rules" | "settings" | "face" | "intro" | "news" | "feedback" | null;

export function App({ controller }: { controller: Controller }) {
  const snap = useSyncExternalStore(controller.subscribe, controller.getSnapshot);
  const [modal, setModal] = useState<Modal>(null);
  /** The top bar's folded menu, on screens too narrow for every button. */
  const [more, setMore] = useState(false);
  /**
   * The opening story (ui/story.tsx): waiting for its first tap, or rolling.
   * Somebody new sees it once, before the first screen; an invite link goes
   * straight to the friends' room. Later, the rules can play it again.
   */
  const [story, setStory] = useState<"waiting" | "rolling" | null>(() =>
    controller.newcomer && !snap.settings.told && !new URLSearchParams(location.search).has("room") ? "waiting" : null,
  );
  const storyDone = useCallback(() => {
    setStory(null);
    controller.updateSettings({ told: true });
  }, [controller]);

  // The table has its own quieter tune; every other screen has the night theme.
  // The story has its own score, from its first tap; before it, silence.
  useEffect(() => {
    if (story) return music.tune(story === "rolling" ? "story" : null);
    music.tune(snap.screen === "game" || snap.screen === "lesson" || snap.screen === "warmup" ? "table" : "menu");
  }, [snap.screen, story]);

  // A tap on the player's own plate opens the face maker.
  useEffect(() => {
    if (snap.faceAsked) setModal("face");
  }, [snap.faceAsked]);

  const closeReactions = useCallback(() => controller.closeReactions(), [controller]);

  // Keyboard: H hint, S scores, R rules, E reactions and T chat (online), Esc closes, Enter continues.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return;
      // In the suggestion box only Escape works, and what was written stays.
      if (e.target instanceof HTMLTextAreaElement && e.key !== "Escape") return;
      if (e.key === "Escape") {
        setModal(null);
        controller.closeTrick();
      }
      // Over a match, the introduction keeps the keys to itself.
      if (modal === "intro") return;
      if (snap.screen === "lesson") {
        if (e.key === "h" || e.key === "H") controller.lessonHint();
        if (e.key === "Enter" && snap.lesson?.status === "success") void (snap.lesson.complete && snap.after ? controller.backToPlay() : controller.lessonNext());
        if ((e.key === "p" || e.key === "P") && snap.passing) controller.pass();
        return;
      }
      if (snap.screen !== "game" || snap.guide) return;
      if (e.key === "h" || e.key === "H") controller.hint();
      if (e.key === "s" || e.key === "S") setModal((m) => (m === "scores" ? null : "scores"));
      if (e.key === "r" || e.key === "R") setModal((m) => (m === "rules" ? null : "rules"));
      if (e.key === "e" || e.key === "E") controller.toggleReactions();
      if ((e.key === "t" || e.key === "T") && !e.ctrlKey && !e.metaKey) {
        // The letter itself must not land in the field that opens.
        e.preventDefault();
        controller.toggleChat();
      }
      // Enter on one of the owl's buttons presses that button instead.
      if (e.key === "Enter" && snap.dealResult && !document.activeElement?.closest(".owl-card")) controller.continueDeal();
      if ((e.key === "p" || e.key === "P") && snap.passing) controller.pass();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [controller, snap.screen, snap.dealResult, snap.passing, snap.lesson?.status, snap.guide, modal]);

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
          <h2>{t("error.title")}</h2>
          <p>{snap.error}</p>
          <p className="muted">{t("error.buildA")} <code>npm run engine</code>{t("error.buildB")}</p>
        </div>
      </div>
    );
  }

  const view = snap.state?.view;
  const contract = snap.contracts.find((c) => c.id === view?.contract);
  const quick = !!view && view.total_deals < 32;
  const dealNo = view ? Math.min(view.deals_played + (view.phase === "finished" ? 0 : 1), view.total_deals) : 0;
  // Until the opening draw ends, nobody is master yet.
  const masterName = !view ? "" : snap.drawing ? "?" : (view.master === snap.me ? t("you") : snap.names[view.master]);
  const masterFace = view && !snap.drawing ? controller.faces[view.master] : null;

  return (
    <>
      {story && <Story onStart={() => setStory("rolling")} onDone={storyDone} />}

      {snap.screen === "menu" && !story && <Menu controller={controller} snap={snap} onFeedback={() => open("feedback")} onRules={() => open("rules")} onIntro={() => open("intro")} onSettings={() => open("settings")} onFace={() => open("face")} onNews={() => open("news")} />}

      {snap.screen === "learn" && <LearnScreen controller={controller} snap={snap} onIntro={() => open("intro")} />}

      {snap.screen === "stats" && <StatsScreen controller={controller} snap={snap} />}

      {snap.screen === "setup" && <Setup controller={controller} snap={snap} onFace={() => open("face")} />}

      {snap.screen === "warmup" && <Warmup key={snap.introAt?.game ?? snap.introAt?.page ?? "first"} controller={controller} snap={snap} onClose={snap.introAt?.again ? () => controller.toMenu() : undefined} />}

      {snap.screen === "online" && <OnlineScreen controller={controller} snap={snap} onFace={() => open("face")} />}

      {snap.screen === "lesson" && snap.lesson && (
        <>
          <LessonBar controller={controller} lesson={snap.lesson} after={snap.after} />
          <Coach controller={controller} lesson={snap.lesson} after={snap.after} />
          {snap.viewingTrick && <LastTrickModal snap={snap} trick={snap.viewingTrick} onClose={() => controller.closeTrick()} />}
          {snap.lesson.choosing && (
            <ContractPicker snap={snap} remaining={snap.lesson.choosing} onChoose={(c) => controller.lessonChoose(c)} />
          )}
          {snap.passing && snap.lesson.status === "playing" && (
            <div className="pass-dock panel">
              <span>{snap.passing === "must" ? t("pass.must") : t("pass.may")}</span>
              <button className="btn primary" onClick={() => controller.pass()}>{t("pass.btn")} <kbd>P</kbd></button>
            </div>
          )}
          {snap.banner && (
            <BannerCard key={snap.banner.id} banner={snap.banner} />
          )}
        </>
      )}

      {(snap.screen === "game" || snap.screen === "lesson") && <Release className="corner" />}

      {snap.screen === "game" && view && snap.guide && <Guide controller={controller} snap={snap} />}

      {snap.screen === "game" && view && !snap.guide && (
        <>
          <header className="topbar">
            <div className="topbar-left">
              <span className="wordmark">LA <em>GRANDE</em></span>
              <span className="deal-count">
                {quick ? (
                  <Rich text={t("bar.quick", dealNo, view.total_deals)} />
                ) : (
                  <Rich text={t("bar.status", dealNo, Math.min(9 - view.remaining.length, 8))} />
                )}
              </span>
              {/* Who scores double: worth reading at a glance. */}
              {!snap.drawing && (
                <span className="master-pill">
                  {masterFace !== null && masterFace !== undefined && <Face who={masterFace} size={1.2} />}
                  <span><Rich text={t("bar.master", masterName)} /></span>
                  <em dir="ltr">×2</em>
                </span>
              )}
            </div>
            <div className="topbar-center">
              {snap.drawing ? (
                <span className="contract-rule">{t("bar.draw")}</span>
              ) : contract && view.phase === "playing" ? (
                <>
                  <span className="contract-name"><GameSigil id={contract.id} size={2} className="bar-sigil" /> {gameName(contract.id)}</span>
                  <span className={`contract-rule${contract.id === "jacks_ladder" ? "" : " cost"}`}>{gameShort(contract.id)}</span>
                </>
              ) : view.phase === "choosing_contract" ? (
                <span className="contract-rule">{view.master === snap.me ? t("bar.yourChoice") : t("bar.choosing", masterName)}</span>
              ) : null}
            </div>
            <nav className="topbar-right">
              <button className="chip info" onClick={() => controller.hint()} disabled={snap.busy || snap.state?.current_player !== snap.me} title={t("bar.hintTitle")}>
                {t("bar.hint")}
              </button>
              <ChatButton controller={controller} snap={snap} />
              <button className="chip icon bar-more" onClick={() => setMore((m) => !m)} aria-expanded={more} aria-label={t("bar.more")}>
                <Burger />
              </button>
              <div className={`bar-buttons${more ? " open" : ""}`}>
                <button className="chip" onClick={() => open("scores")} title={t("bar.scoresTitle")}>{t("bar.scores")}</button>
                <button className="chip" onClick={() => open("rules")} title={t("bar.rulesTitle")}>{t("bar.rules")}</button>
                <button className="chip icon" onClick={() => controller.updateSettings({ muted: !snap.settings.muted })} title={snap.settings.muted ? t("bar.unmute") : t("bar.mute")} aria-label={t("bar.toggleSound")}>
                  {snap.settings.muted ? <SpeakerOff /> : <SpeakerOn />}
                  <span className="bar-label">{snap.settings.muted ? t("bar.soundOff") : t("bar.soundOn")}</span>
                </button>
                <button className="chip icon" onClick={() => open("settings")} title={t("bar.settings")} aria-label={t("bar.settings")}>
                  <Gear />
                  <span className="bar-label">{t("bar.settings")}</span>
                </button>
                <button className="chip" onClick={() => { setMore(false); controller.toMenu(); }}>{t("bar.menu")}</button>
                <Release className="in-menu" />
              </div>
            </nav>
          </header>

          {snap.viewingTrick && <LastTrickModal snap={snap} trick={snap.viewingTrick} onClose={() => controller.closeTrick()} />}

          {snap.online && <OnlineDock controller={controller} snap={snap} />}

          {!quick && !snap.choosing && !snap.drawing && <MasterGames snap={snap} />}

          {snap.line && !snap.choosing && !snap.drawing && !snap.dealResult && !snap.matchEnd && <StrengthLine line={snap.line} snap={snap} />}

          {snap.intro && <GameIntro controller={controller} snap={snap} />}

          {snap.choosing && <ContractPicker snap={snap} onChoose={(c) => controller.chooseContract(c)} />}

          {snap.passing && (
            <div className="pass-dock panel">
              <span>{snap.passing === "must" ? t("pass.must") : t("pass.may")}</span>
              <button className="btn primary" onClick={() => controller.pass()}>{t("pass.btn")} <kbd>P</kbd></button>
            </div>
          )}

          {snap.banner && (
            <BannerCard key={snap.banner.id} banner={snap.banner} />
          )}


          {snap.dealResult && !snap.matchEnd && (
            <DealResultPanel controller={controller} snap={snap} result={snap.dealResult} onContinue={() => controller.continueDeal()} />
          )}
          {snap.matchEnd && (
            <MatchEndPanel
              controller={controller}
              snap={snap}
              onAgain={() => controller.again()}
              onMenu={() => controller.toMenu()}
              onScores={() => open("scores")}
              onStats={() => controller.openStats()}
            />
          )}
        </>
      )}

      {snap.speech && snap.screen === "game" && <SpeechBubble key={snap.speech.id} speech={snap.speech} />}
      {snap.screen === "game" && snap.reactions.map((r) => <SpeechBubble key={r.id} speech={r} />)}
      {snap.reacting && snap.screen === "game" && (
        <ReactionPicker spot={snap.reacting} face={snap.settings.face || null} onPick={(id) => controller.react(id)} onFace={() => controller.askFace()} onChat={() => { controller.closeReactions(); controller.toggleChat(true); }} onClose={closeReactions} />
      )}
      {snap.online?.chatOpen && snap.screen === "game" && <ChatPanel controller={controller} online={snap.online} />}

      {snap.notice && (snap.screen === "game" || snap.screen === "lesson") && (
        <div className="notice" key={snap.notice.id} role="status" style={{ animationDuration: `${snap.notice.duration}ms` }}>
          <Spark size={10} /> <span><Words text={snap.notice.text} /></span> <Spark size={10} />
        </div>
      )}

      {snap.unlock && <UnlockToast key={snap.unlock.id} id={snap.unlock.achievement} duration={snap.unlock.duration} />}

      {snap.toast && (
        <div className="toast" key={snap.toast.id} role="status">
          {snap.toast.text}
        </div>
      )}

      {modal === "scores" && <ScoreSheet controller={controller} snap={snap} onClose={() => setModal(null)} />}
      {modal === "rules" && <RulesModal snap={snap} onClose={() => setModal(null)} onIntro={() => open("intro")} onStory={snap.screen === "menu" ? () => { setModal(null); setStory("waiting"); } : undefined} />}
      {modal === "intro" && <Warmup controller={controller} snap={snap} onClose={() => setModal(null)} />}
      {modal === "settings" && <SettingsModal controller={controller} snap={snap} onClose={() => setModal(null)} onFace={() => open("face")} onNews={() => open("news")} onFeedback={() => open("feedback")} />}
      {modal === "feedback" && <FeedbackModal onClose={() => setModal(null)} />}
      {modal === "news" && <NewsModal onClose={() => setModal(null)} />}
      {modal === "face" && <FaceMaker controller={controller} snap={snap} onClose={() => setModal(null)} />}
    </>
  );
}

/** What has just happened, big, over the table. A new game arrives in its own colours. */
function BannerCard({ banner: { title, sub, game } }: { banner: Banner }) {
  return (
    <div className={`banner${game ? ` themed tone-${game}` : ""}`}>
      {game && <span className="banner-sign"><GameSigil id={game} size={5} /></span>}
      <div className="banner-title">{title}</div>
      {sub && <div className="banner-sub">{sub}</div>}
    </div>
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
