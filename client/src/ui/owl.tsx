// The night owl: says one useful thing after a deal, offers the lesson that
// fits it, and keeps the stars. Also tonight's hand, its result and its link.
import type { Advice, Controller, Snapshot } from "../game/controller";
import { GAME_LESSON, type CoachState } from "../game/coach";
import type { DailyView } from "../game/daily";
import { dailyDeal, liveStreak, today } from "../game/daily";
import { LESSONS } from "../game/lessons";
import { cardLabel } from "../game/cards";
import type { Contract } from "../engine/protocol";
import { gameName, localLesson, t } from "../i18n";
import { play } from "../audio/sound";
import { GameSigil, PixelArt, Spark } from "./icons";
import type { ReactNode } from "react";

const OWL = [
  "..v..........v..",
  ".vvv........vvv.",
  ".vvvvvvvvvvvvvv.",
  ".vwwwwvvvvwwwwv.",
  "vwwggwwvvwwggwwv",
  "vwggkkwvvwkkggwv",
  "vwggkkwoowkkggwv",
  "vvwwwwvoovwwwwvv",
  ".vvvvvvoovvvvvv.",
  ".vvmvmvmvmvmvvv.",
  ".vvvmvmvmvmvvvv.",
  "..vvvmvmvmvvvv..",
  "...vvvvvvvvvv...",
  "....oo....oo....",
];

export const Owl = ({ size = 3 }: { size?: number }) => <PixelArt art={OWL} size={size} className="owl" />;

const lessonTitle = (id: string) => localLesson(LESSONS.find((l) => l.id === id)!).title;
const mission = (id: string) => t(`real.${id}` as "real.trick");

/** The owl and its words. */
function Says({ children, actions }: { children: ReactNode; actions?: ReactNode }) {
  return (
    <div className="owl-card">
      <Owl />
      <div className="owl-words">
        <div className="owl-text">{children}</div>
        {actions && <div className="owl-actions">{actions}</div>}
      </div>
    </div>
  );
}

const Drill = ({ controller, id, primary }: { controller: Controller; id: string; primary?: boolean }) => (
  <button className={`btn owl-btn ${primary ? "blue" : ""}`} onClick={() => void controller.practise(id)}>{t("owl.drill")}</button>
);

/** Why this lesson, now. */
function why(id: string, contract: Contract | null): string {
  switch (id) {
    case "order": case "follow": case "lead": case "points": case "master":
      return t(`need.${id}`);
    case "jacks": case "aces":
      return t("need.ladder");
  }
  if (contract && GAME_LESSON[contract] === id) return t("need.game", gameName(contract));
  const game = (Object.keys(GAME_LESSON) as Contract[]).find((c) => GAME_LESSON[c] === id);
  return game ? t("need.gameBefore", gameName(game)) : t("owl.next", lessonTitle(id));
}

/** After a deal: the same cards in the AI's hands, then one piece of advice. */
export function DealAdvice({ controller, advice, points, contract }: { controller: Controller; advice: Advice; points: number; contract: Contract }) {
  const { ai, moment, rewind, stars, lesson } = advice;
  const drill = lesson?.needed ? lesson.id : null;
  return (
    <div className="advice">
      {ai !== null && <AiLine points={points} ai={ai} />}
      {stars.slice(0, 2).map((id) => (
        <p className="star-line" key={id}><Spark size={8} /> {t("owl.star", lessonTitle(id))}</p>
      ))}
      {moment ? (
        <Says
          actions={(rewind || drill) && (
            <>
              {rewind && (
                <button className="btn violet owl-btn" onClick={() => void controller.turnBack()}>
                  {t("rewind.button")} <small>{t("rewind.once")}</small>
                </button>
              )}
              {drill && <Drill controller={controller} id={drill} primary={!rewind} />}
            </>
          )}
        >
          {moment.took.length
            ? t("owl.moment", cardLabel(moment.card), moment.took.map(cardLabel).join(" "), cardLabel(moment.alt))
            : t("owl.momentRound", cardLabel(moment.card), moment.points, cardLabel(moment.alt))}
        </Says>
      ) : drill ? (
        <Says actions={<Drill controller={controller} id={drill} primary />}>{why(drill, contract)}</Says>
      ) : null}
    </div>
  );
}

function AiLine({ points, ai }: { points: number; ai: number }) {
  const tone = points < ai ? "won" : points === ai ? "even" : "lost";
  return (
    <p className={`ai-line ${tone}`}>
      {tone === "won" ? t("ai.won", ai, points) : tone === "even" ? t("ai.even", ai) : t("ai.lost", ai, points)}
    </p>
  );
}

/** Fifteen stars: unlit, lit by a lesson, blazing once done in a real game. */
export function Stars({ coach, done }: { coach: CoachState; done: string[] }) {
  return (
    <span className="stars15" role="img" aria-label={t("sky.count", done.length, coach.proven.length)}>
      {LESSONS.map((l) => {
        const real = coach.proven.includes(l.id);
        return <i key={l.id} className={real ? "real" : done.includes(l.id) ? "lit" : ""}><Spark size={real ? 11 : 8} dim={!real} /></i>;
      })}
    </span>
  );
}

/** The menu's and the final screen's word from the owl. */
export function OwlOffer({ controller, snap, stars = true }: { controller: Controller; snap: Snapshot; stars?: boolean }) {
  const { lesson, mission: next } = controller.owlOffer;
  const { duels } = snap.coach;
  return (
    <Says actions={lesson && <Drill controller={controller} id={lesson.id} primary />}>
      {lesson ? (lesson.needed ? why(lesson.id, null) : t("owl.next", lessonTitle(lesson.id))) : next ? t("owl.mission", mission(next)) : t("owl.all")}
      {stars && <Stars coach={snap.coach} done={snap.lessonsDone} />}
      {duels.played > 0 && stars && <small className="owl-tally">{t("ai.tally", duels.held, duels.played)}</small>}
      {/* Phones show the stars as a count, on one line. */}
      {stars && <small className="owl-count" dir="ltr" aria-hidden><Spark size={7} /> {snap.lessonsDone.length} / {LESSONS.length}</small>}
    </Says>
  );
}

/** In the introduction of a game: what to aim for, and the lesson first for whoever wants it. */
export function IntroGoal({ controller, snap, contract }: { controller: Controller; snap: Snapshot; contract: Contract }) {
  const id = GAME_LESSON[contract];
  const offer = !snap.night && !snap.lessonsDone.includes(id);
  return (
    <>
      {!snap.coach.proven.includes(id) && <p className="intro-goal"><Spark size={7} /> {mission(id)}</p>}
      {offer && <button className="link-btn intro-try" onClick={() => void controller.practise(id)}>{t("intro.try")}</button>}
    </>
  );
}

// --- tonight's hand ---

export function NightButton({ controller, snap }: { controller: Controller; snap: Snapshot }) {
  const date = today();
  const { contract } = dailyDeal(date);
  const done = snap.daily.date === date ? snap.daily.result : null;
  const streak = liveStreak(snap.daily);
  return (
    <button className={`night-btn${done ? " done" : ""}`} disabled={!snap.ready} onClick={() => void controller.startDaily()}>
      <GameSigil id={contract} size={3} />
      <span className="night-text">
        <b>{t("daily.title")}</b>
        <small>{done ? t("daily.score", done.points, done.ai) : t("daily.note")}</small>
      </span>
      {streak > 0 && <span className="night-streak" title={t("daily.streak", streak)}><Spark size={6} />{streak}</span>}
    </button>
  );
}

/** A friend sent a hand: that comes before anything else. */
export function ChallengeCard({ controller, snap, fresh }: { controller: Controller; snap: Snapshot; fresh?: boolean }) {
  const c = snap.challenge!;
  return (
    <div className="challenge">
      <p>{t("challenge.title", c.points)}</p>
      <button className="btn primary big" disabled={!snap.ready} onClick={() => (fresh ? controller.openSetup("cards") : void controller.startDaily(c))}>
        {snap.ready ? t("challenge.play") : t("menu.loading")}
      </button>
    </div>
  );
}

export function NightPanel({ controller, snap, night }: { controller: Controller; snap: Snapshot; night: DailyView }) {
  const { points, ai, rounds } = night.result!;
  const rival = night.friend ?? ai;
  const tone = points < rival ? "won" : points === rival ? "even" : "lost";
  const rows: [string, number][] = [[t("you"), points], [t("daily.ai"), ai]];
  if (night.friend !== null) rows.push([t("daily.friend"), night.friend]);
  rows.sort((a, b) => a[1] - b[1]);
  return (
    <div className="scrim">
      <div className={`panel night-panel ${tone}`} role="dialog" aria-label={t("daily.title")}>
        <div className="eyebrow">{t("daily.title")} · {gameName(night.contract)}</div>
        <h2>{t(`daily.${tone}`)}</h2>
        <ol className="night-rows">
          {rows.map(([name, n], i) => (
            <li key={name} className={name === t("you") ? "me" : ""}><span>{i + 1}</span><b>{name}</b><em>{t("t.pts", n)}</em></li>
          ))}
        </ol>
        <p className="night-rounds" aria-hidden>{rounds.map((r, i) => <i key={i} className={r} style={{ animationDelay: `${i * 0.07}s` }} />)}</p>
        <p className="night-same">
          {t("daily.same")} {night.counted ? (snap.daily.streak > 1 ? t("daily.streak", snap.daily.streak) : t("daily.tomorrow")) : ""}
        </p>
        <div className="night-actions">
          <button className="btn primary big" autoFocus onClick={() => void controller.shareDaily()}>{t("daily.share")}</button>
          <button className="btn" onClick={() => void controller.startDaily(night)}>{t("daily.again")}</button>
          <button className="btn" onClick={() => { play("click"); void controller.newMatch(true); }}>{t("menu.quick")}</button>
          <button className="link-btn" onClick={() => controller.toMenu()}>{t("bar.menu")}</button>
        </div>
      </div>
    </div>
  );
}
