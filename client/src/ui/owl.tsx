// The night owl: says one useful thing after a deal, offers the lesson that
// fits it, and keeps the stars.
import type { Advice, Controller, Snapshot } from "../game/controller";
import { GAME_LESSON } from "../game/coach";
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

/** After a deal: one piece of advice. */
export function DealAdvice({ controller, advice, contract }: { controller: Controller; advice: Advice; contract: Contract }) {
  const { moment, rewind, lesson } = advice;
  const drill = lesson?.needed ? lesson.id : null;
  // A costly card that won its own trick is not something it "took".
  const caught = moment?.took.filter((card) => card !== moment.card) ?? [];
  return (
    <div className="advice">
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
            text={caught.length
              ? t("owl.moment", cardLabel(moment.card), caught.map(cardLabel).join(" "), cardLabel(moment.alt))
              : t("owl.momentRound", cardLabel(moment.card), moment.points, cardLabel(moment.alt))}
          />
        </Says>
      ) : drill ? (
        <Says actions={<Drill controller={controller} id={drill} primary />}><Words text={why(drill, contract)} /></Says>
      ) : null}
    </div>
  );
}

/** A star for each lesson, lit once it is finished. */
export function Stars({ done }: { done: string[] }) {
  return (
    <span className="stars15" aria-hidden>
      {LESSONS.map((l) => <i key={l.id} className={done.includes(l.id) ? "lit" : ""}><Spark size={8} dim={!done.includes(l.id)} /></i>)}
    </span>
  );
}

/** The menu's and the final screen's word from the owl: a lesson worth taking, or nothing. */
export function OwlOffer({ controller, snap, stars = true }: { controller: Controller; snap: Snapshot; stars?: boolean }) {
  const lesson = controller.owlOffer;
  if (!lesson) return null;
  return (
    <Says actions={<Drill controller={controller} id={lesson.id} primary />}>
      <Words text={lesson.needed ? why(lesson.id, null) : t("owl.next", lessonTitle(lesson.id))} />
      {stars && <Stars done={snap.lessonsDone} />}
      {/* Phones show the stars as a count, on one line. */}
      {stars && <small className="owl-count" dir="ltr" aria-hidden><Spark size={7} /> {snap.lessonsDone.length} / {LESSONS.length}</small>}
    </Says>
  );
}

/** In the introduction of a game: its lesson first, for whoever wants it. */
export function IntroLesson({ controller, snap, contract }: { controller: Controller; snap: Snapshot; contract: Contract }) {
  const id = GAME_LESSON[contract];
  if (snap.lessonsDone.includes(id)) return null;
  return <button className="link-btn intro-try" onClick={() => void controller.practise(id)}>{t("intro.try")}</button>;
}
