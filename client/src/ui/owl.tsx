// The night owl: says one useful thing after a deal, offers the lesson that
// fits it, and keeps the stars.
import type { Advice, Controller, Snapshot } from "../game/controller";
import { GAME_LESSON, type CoachState } from "../game/coach";
import { LESSONS } from "../game/lessons";
import { cardLabel } from "../game/cards";
import type { Contract } from "../engine/protocol";
import { gameName, localLesson, t } from "../i18n";
import { Words } from "../i18n/Rich";
import { PixelArt, Spark } from "./icons";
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
          <Words
            text={moment.took.length
              ? t("owl.moment", cardLabel(moment.card), moment.took.map(cardLabel).join(" "), cardLabel(moment.alt))
              : t("owl.momentRound", cardLabel(moment.card), moment.points, cardLabel(moment.alt))}
          />
        </Says>
      ) : drill ? (
        <Says actions={<Drill controller={controller} id={drill} primary />}><Words text={why(drill, contract)} /></Says>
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
      <Words text={lesson ? (lesson.needed ? why(lesson.id, null) : t("owl.next", lessonTitle(lesson.id))) : next ? t("owl.mission", mission(next)) : t("owl.all")} />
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
  const offer = !snap.lessonsDone.includes(id);
  return (
    <>
      {!snap.coach.proven.includes(id) && <p className="intro-goal"><Spark size={7} /> <Words text={mission(id)} /></p>}
      {offer && <button className="link-btn intro-try" onClick={() => void controller.practise(id)}>{t("intro.try")}</button>}
    </>
  );
}
