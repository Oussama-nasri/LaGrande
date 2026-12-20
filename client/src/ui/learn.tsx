// The lessons: a map of short interactive lessons, and, during one, a slim
// coach strip under the top bar that says one thing at a time.
import type { Controller, Snapshot } from "../game/controller";
import { LESSONS, type Lesson } from "../game/lessons";
import { localLesson, t } from "../i18n";
import { Rich, Words } from "../i18n/Rich";
import type { LessonView } from "../game/tutor";
import { cardImage } from "../table/cardArt";
import { GameSigil, Spark } from "./icons";
import { Stars } from "./owl";

function MiniCard({ card, mark }: { card: string; mark?: boolean }) {
  return <img className={`mini-card${mark ? " mark" : ""}`} src={cardImage(card)} alt={card} draggable={false} />;
}

function LessonIcon({ lesson }: { lesson: Lesson }) {
  return "card" in lesson.icon ? <MiniCard card={lesson.icon.card} /> : <GameSigil id={lesson.icon.sigil} size={3} className="tile-sigil" />;
}

export function LearnScreen({ controller, snap, onIntro }: { controller: Controller; snap: Snapshot; onIntro: () => void }) {
  const done = new Set(snap.lessonsDone);
  const next = controller.nextLessonIndex();
  const all = LESSONS.every((l) => done.has(l.id));
  const lessons = LESSONS.map(localLesson);
  return (
    <div className="learn">
      <header className="learn-head">
        <button className="chip" onClick={() => controller.toMenu()}>{t("learn.back")}</button>
        <h1 className="learn-title">{t("learn.title")}</h1>
        <div className="learn-progress" aria-label={t("learn.progress", done.size, LESSONS.length)}>
          <b>{done.size}</b> / {LESSONS.length}
        </div>
      </header>
      <p className="learn-lede">
        {t("learn.lede")}
        <Stars coach={snap.coach} done={snap.lessonsDone} />
        <small>{t("sky.note")}</small>
      </p>
      <button className="learn-intro" onClick={onIntro}>
        <span className="learn-intro-cards" aria-hidden><MiniCard card="KH" /><MiniCard card="10H" mark /></span>
        <span><b>{t("learn.introTitle")}</b><small>{t("learn.introNote")}</small></span>
      </button>
      <div className="learn-chapters">
        {[0, 1, 2, 3, 4].map((ch) => t(`chapter.${ch}` as "chapter.0")).map((name, ch) => (
          <section className="chapter" key={name}>
            <h2 className="chapter-name">
              <span className="chapter-no">{ch + 1}</span> {name}
            </h2>
            <div className="lesson-row">
              {lessons.map((l, i) =>
                l.chapter !== ch ? null : (
                  <button
                    key={l.id}
                    className={`lesson-tile${done.has(l.id) ? " done" : ""}${i === next && !all ? " next" : ""}`}
                    onClick={() => controller.startLesson(i)}
                  >
                    <span className="tile-no">{i + 1}</span>
                    <span className="tile-icon"><LessonIcon lesson={l} /></span>
                    <span className="tile-title">{l.title}</span>
                    {snap.coach.proven.includes(l.id) ? (
                      <span className="tile-star" title={t(`real.${l.id}` as "real.trick")}><Spark size={12} /></span>
                    ) : done.has(l.id) && <span className="tile-tick" aria-label={t("learn.done")}>✓</span>}
                  </button>
                ),
              )}
            </div>
          </section>
        ))}
      </div>
      <footer className="learn-foot">
        {all ? (
          <>
            <button className="btn primary big" onClick={() => controller.playAfterLessons()}>{t("learn.playMatch")}</button>
            <button className="btn" onClick={() => controller.startLesson(0)}>{t("learn.startOver")}</button>
          </>
        ) : (
          <button className="btn primary big" onClick={() => controller.startLesson(next)}>
            {done.size ? t("learn.continue") : t("learn.start")} · {lessons[next].title}
          </button>
        )}
      </footer>
    </div>
  );
}

/** The top bar during a lesson. */
export function LessonBar({ controller, lesson, after }: { controller: Controller; lesson: LessonView; after: Snapshot["after"] }) {
  return (
    <header className="topbar lesson-bar">
      <div className="topbar-left">
        <span className="wordmark">{t("lesson.word")}</span>
        <span className="deal-count"><Rich text={t("lesson.of", lesson.index + 1, lesson.total, lesson.chapter)} /></span>
      </div>
      <div className="topbar-center">
        <span className="contract-name">{lesson.title}</span>
      </div>
      <nav className="topbar-right">
        <button className="chip info" onClick={() => controller.lessonHint()} disabled={lesson.status !== "playing"} title={t("bar.hintTitle")}>{t("bar.hint")}</button>
        <button className="chip" onClick={() => controller.lessonRetry()} title={t("lesson.restart")}>↺</button>
        {after === "match" && lesson.complete && lesson.status === "success" ? null : after === "match" ? (
          <button className="chip hot" onClick={() => void controller.backToPlay()}>{t("lesson.back")}</button>
        ) : (
          <button className="chip" onClick={() => controller.openLearn()}>{t("lesson.lessons")}</button>
        )}
      </nav>
    </header>
  );
}

/** One line at a time: the step's instruction, then what happened. */
export function Coach({ controller, lesson, after: back }: { controller: Controller; lesson: LessonView; after: Snapshot["after"] }) {
  const after = lesson.status === "success" || lesson.status === "fail";
  const text = after ? lesson.feedback : lesson.coach;
  const lastOfAll = lesson.complete && lesson.index + 1 >= lesson.total;
  return (
    <div className={`coach ${lesson.status}`} role="status" aria-live="polite">
      <div className="coach-steps" aria-label={t("coach.step", lesson.step + 1, lesson.steps)}>
        {Array.from({ length: lesson.steps }, (_, i) => (
          <span key={i} className={`step-dot${i < lesson.step || (i === lesson.step && lesson.status === "success") ? " done" : ""}${i === lesson.step ? " now" : ""}`} />
        ))}
      </div>
      <div className="coach-main" key={`${lesson.id}-${lesson.step}-${after ? lesson.status : "go"}`}>
        <p className="coach-text">
          {lesson.status === "success" && <Spark size={8} />} {text && <Words text={text} />}
        </p>
        <div className="coach-sub">
          {lesson.nudge ? (
            <span className="coach-nudge">{lesson.nudge}</span>
          ) : lesson.status === "watching" ? (
            <span className="coach-goal watch">{t("coach.watch")}</span>
          ) : !after && lesson.goal ? (
            <span className="coach-goal">{lesson.goal}</span>
          ) : null}
        </div>
      </div>
      {lesson.show && !after && (
        <figure className="coach-cards">
          <div className="coach-card-row">
            {lesson.show.cards.map((c) => <MiniCard key={c} card={c} mark={lesson.show?.mark?.includes(c)} />)}
          </div>
          {lesson.show.caption && <figcaption>{lesson.show.caption}</figcaption>}
        </figure>
      )}
      <div className="coach-actions">
        {lesson.status === "fail" && (
          <button className="btn primary" onClick={() => controller.lessonRetry()}>{t("coach.retry")}</button>
        )}
        {lesson.status === "success" && lesson.watch && (
          <button className="btn" onClick={() => controller.lessonRetry()}>{t("coach.watchAgain")}</button>
        )}
        {lesson.status === "success" && lesson.complete && back && (
          <button className="btn primary" onClick={() => void controller.backToPlay()}>{back === "match" ? t("lesson.back") : t("lesson.real")}</button>
        )}
        {lesson.status === "success" && !lastOfAll && !(lesson.complete && back) && (
          <button className="btn primary" onClick={() => controller.lessonNext()}>
            {lesson.complete ? t("coach.nextLesson") : t("coach.next")} <kbd>↵</kbd>
          </button>
        )}
        {lastOfAll && !back && (
          <>
            <button className="btn" onClick={() => controller.openLearn()}>{t("lesson.lessons")}</button>
            <button className="btn primary" onClick={() => controller.playAfterLessons()}>{t("learn.playMatch")}</button>
          </>
        )}
      </div>
    </div>
  );
}
