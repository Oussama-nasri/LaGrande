// The lessons: a map of short interactive lessons, and, during one, a slim
// coach strip under the top bar that says one thing at a time.
import type { Controller, Snapshot } from "../game/controller";
import { CHAPTERS, LESSONS, type Lesson } from "../game/lessons";
import type { LessonView } from "../game/tutor";
import { cardImage } from "../table/cardArt";
import { GameSigil, Spark } from "./icons";

function MiniCard({ card, mark }: { card: string; mark?: boolean }) {
  return <img className={`mini-card${mark ? " mark" : ""}`} src={cardImage(card)} alt={card} draggable={false} />;
}

function LessonIcon({ lesson }: { lesson: Lesson }) {
  return "card" in lesson.icon ? <MiniCard card={lesson.icon.card} /> : <GameSigil id={lesson.icon.sigil} size={3} className="tile-sigil" />;
}

export function LearnScreen({ controller, snap }: { controller: Controller; snap: Snapshot }) {
  const done = new Set(snap.lessonsDone);
  const next = controller.nextLessonIndex();
  const all = LESSONS.every((l) => done.has(l.id));
  return (
    <div className="learn">
      <header className="learn-head">
        <button className="chip" onClick={() => controller.toMenu()}>‹ Menu</button>
        <h1 className="learn-title">Learn to play</h1>
        <div className="learn-progress" aria-label={`${done.size} of ${LESSONS.length} lessons done`}>
          <b>{done.size}</b> / {LESSONS.length}
        </div>
      </header>
      <p className="learn-lede">
        Short lessons on the real table. Play each one, from your first trick to the master's choice.
      </p>
      <div className="learn-chapters">
        {CHAPTERS.map((name, ch) => (
          <section className="chapter" key={name}>
            <h2 className="chapter-name">
              <span className="chapter-no">{ch + 1}</span> {name}
            </h2>
            <div className="lesson-row">
              {LESSONS.map((l, i) =>
                l.chapter !== ch ? null : (
                  <button
                    key={l.id}
                    className={`lesson-tile${done.has(l.id) ? " done" : ""}${i === next && !all ? " next" : ""}`}
                    onClick={() => controller.startLesson(i)}
                  >
                    <span className="tile-no">{i + 1}</span>
                    <span className="tile-icon"><LessonIcon lesson={l} /></span>
                    <span className="tile-title">{l.title}</span>
                    {done.has(l.id) && <span className="tile-tick" aria-label="done">✓</span>}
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
            <button className="btn primary big" onClick={() => controller.playAfterLessons()}>Play a match</button>
            <button className="btn" onClick={() => controller.startLesson(0)}>Start over</button>
          </>
        ) : (
          <button className="btn primary big" onClick={() => controller.startLesson(next)}>
            {done.size ? "Continue" : "Start"} · {LESSONS[next].title}
          </button>
        )}
      </footer>
    </div>
  );
}

/** The top bar during a lesson. */
export function LessonBar({ controller, lesson }: { controller: Controller; lesson: LessonView }) {
  return (
    <header className="topbar lesson-bar">
      <div className="topbar-left">
        <span className="wordmark">LEARN</span>
        <span className="deal-count">Lesson <b>{lesson.index + 1}</b> / {lesson.total} · {lesson.chapter}</span>
      </div>
      <div className="topbar-center">
        <span className="contract-name">{lesson.title}</span>
      </div>
      <nav className="topbar-right">
        <button className="chip hot" onClick={() => controller.lessonHint()} disabled={lesson.status !== "playing"} title="Hint (H)">Hint</button>
        <button className="chip" onClick={() => controller.lessonRetry()} title="Restart this step">↺</button>
        <button className="chip" onClick={() => controller.openLearn()}>Lessons</button>
      </nav>
    </header>
  );
}

/** One line at a time: the step's instruction, then what happened. */
export function Coach({ controller, lesson }: { controller: Controller; lesson: LessonView }) {
  const after = lesson.status === "success" || lesson.status === "fail";
  const text = after ? lesson.feedback : lesson.coach;
  const lastOfAll = lesson.complete && lesson.index + 1 >= lesson.total;
  return (
    <div className={`coach ${lesson.status}`} role="status" aria-live="polite">
      <div className="coach-steps" aria-label={`Step ${lesson.step + 1} of ${lesson.steps}`}>
        {Array.from({ length: lesson.steps }, (_, i) => (
          <span key={i} className={`step-dot${i < lesson.step || (i === lesson.step && lesson.status === "success") ? " done" : ""}${i === lesson.step ? " now" : ""}`} />
        ))}
      </div>
      <div className="coach-main" key={`${lesson.id}-${lesson.step}-${after ? lesson.status : "go"}`}>
        <p className="coach-text">
          {lesson.status === "success" && <Spark size={8} />} {text}
        </p>
        <div className="coach-sub">
          {lesson.nudge ? (
            <span className="coach-nudge">{lesson.nudge}</span>
          ) : lesson.status === "watching" ? (
            <span className="coach-goal watch">Watch</span>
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
          <button className="btn red" onClick={() => controller.lessonRetry()}>Try again</button>
        )}
        {lesson.status === "success" && lesson.watch && (
          <button className="btn" onClick={() => controller.lessonRetry()}>Watch again</button>
        )}
        {lesson.status === "success" && !lastOfAll && (
          <button className="btn primary" onClick={() => controller.lessonNext()}>
            {lesson.complete ? "Next lesson" : "Next"} <kbd>↵</kbd>
          </button>
        )}
        {lastOfAll && (
          <>
            <button className="btn" onClick={() => controller.openLearn()}>Lessons</button>
            <button className="btn primary" onClick={() => controller.playAfterLessons()}>Play a match</button>
          </>
        )}
      </div>
    </div>
  );
}
