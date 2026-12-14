// Runs the lessons. A lesson is a few short steps, each a tiny scripted
// situation on the real table: the bots play the cards the lesson gives them,
// the player plays for real, and the step checks what happened. Mistakes are
// shown, not punished: the step explains and offers another try.
import type { Card, Contract, Seat } from "../engine/protocol";
import type { Table } from "../table/Table";
import { play } from "../audio/sound";
import { SUIT_SYMBOL, TRICK_ORDER, cardLabel, rankOf, suitOf } from "./cards";
import type { LastTrick, Passing, TableModel } from "./model";
import { ladderPassing, legalForLadder, legalForTrick, trickPoints, trickWinner } from "./rules";
import { LESSONS, type Lesson, type Step, type StepLog } from "./lessons";
import { localLesson, t } from "../i18n";

export type LessonStatus = "dealing" | "watching" | "playing" | "success" | "fail";

/** What the UI shows during a lesson. */
export interface LessonView {
  id: string;
  index: number;
  total: number;
  title: string;
  chapter: string;
  step: number;
  steps: number;
  status: LessonStatus;
  coach: string;
  goal?: string;
  show?: Step["show"];
  /** After the step: what happened and why. */
  feedback: string | null;
  /** A short reason when a card cannot be played. */
  nudge: string | null;
  passing: Passing;
  /** The games still open, when the step asks the player to pick one. */
  choosing: Contract[] | null;
  watch: boolean;
  /** The lesson's last step has been passed. */
  complete: boolean;
}

export interface TutorHost {
  table: Table;
  names: () => string[];
  faces: () => TableModel["faces"];
  show: (view: LessonView | null) => void;
  notice: (text: string, duration?: number) => void;
  banner: (title: string, sub?: string) => void;
  /** Animation time multiplier (1 normal). */
  pace: () => number;
  completed: (id: string) => void;
}

const HUMAN: Seat = 0;
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const label = cardLabel;

export class Tutor {
  private lessonIndex = 0;
  private stepIndex = 0;
  private token = 0;
  private view: LessonView | null = null;
  // The table during a step.
  private hands: Card[][] = [[], [], [], []];
  private trick: { seat: Seat; card: Card }[] = [];
  private ladder: Card[] = [];
  private lastTrick: LastTrick | null = null;
  private tricksWon = [0, 0, 0, 0];
  private toPlay: Seat | null = null;
  private trickNo = 1;
  private scripts: (Card | "pass")[][] = [[], [], [], []];
  private log: StepLog = emptyLog();
  private idleTimer = 0;
  /** True only while the step waits for the player: taps at other moments are ignored. */
  private awaiting = false;

  constructor(private host: TutorHost) {}

  get current(): LessonView | null {
    return this.view;
  }

  /** The last collected trick, for the enlarged view. */
  get shownTrick(): LastTrick | null {
    return this.lastTrick;
  }

  start(index: number) {
    this.lessonIndex = Math.max(0, Math.min(LESSONS.length - 1, index));
    this.stepIndex = 0;
    this.host.table.clear();
    void this.runStep();
  }

  stop() {
    this.token++;
    this.awaiting = false;
    clearTimeout(this.idleTimer);
    this.view = null;
    this.host.show(null);
  }

  /** Next step, or the end of the lesson. */
  next() {
    if (!this.view || this.view.status !== "success") return;
    const lesson = this.lesson();
    if (this.stepIndex + 1 < lesson.steps.length) {
      this.stepIndex++;
      void this.runStep();
    }
  }

  retry() {
    void this.runStep();
  }

  hint() {
    const step = this.step();
    if (this.view?.status !== "playing") return;
    for (const c of step.hint ?? []) if (this.hands[HUMAN].includes(c)) this.host.table.pulse(c);
  }

  // ---------- the player's actions ----------

  tap(card: Card) {
    const v = this.view;
    if (!v || v.status !== "playing" || !this.awaiting || this.step().task) return;
    const legal = this.legal(HUMAN);
    if (!legal.includes(card)) {
      this.host.table.shakeCard(card);
      play("pass");
      this.update({ nudge: this.whyNot(card) });
      return;
    }
    this.awaiting = false;
    this.armIdle(false);
    this.update({ nudge: null });
    void this.humanPlays(card);
  }

  pass() {
    const v = this.view;
    if (!v || v.status !== "playing" || !this.awaiting || !this.isLadder()) return;
    if (!ladderPassing(this.hands[HUMAN], this.ladder)) return;
    this.awaiting = false;
    this.armIdle(false);
    this.log.passed = true;
    void this.humanPasses();
  }

  tapLastTrick() {
    if (this.view?.status !== "playing" || this.step().task !== "last") return;
    this.log.tappedLast = true;
    this.armIdle(false);
    this.finish(this.token);
  }

  choose(contract: Contract) {
    if (this.view?.status !== "playing" || this.step().task !== "choose") return;
    this.log.chose = contract;
    play("choose");
    this.armIdle(false);
    this.update({ choosing: null });
    this.finish(this.token);
  }

  // ---------- running a step ----------

  /** The lesson being played, in the current language. */
  private lesson(): Lesson {
    return localLesson(LESSONS[this.lessonIndex]);
  }

  private step(): Step {
    return this.lesson().steps[this.stepIndex];
  }

  /** After a language switch: the same moment, in the new words. */
  relabel() {
    if (!this.view) return;
    const lesson = this.lesson();
    const step = this.step();
    const after = this.view.status === "success" || this.view.status === "fail";
    this.update({
      title: lesson.title,
      chapter: t(`chapter.${lesson.chapter}` as "chapter.0"),
      coach: step.coach,
      goal: step.goal,
      show: step.show,
      // A reaction to the player's move cannot be rebuilt; drop it rather than mix languages.
      ...(after ? { feedback: this.view.status === "success" ? resolve(step.success, this.log, this.host.names()) : (step.fail ? step.fail(this.log, this.host.names()) : t("lesson.notQuite")) } : {}),
      nudge: null,
    });
  }

  private isLadder() {
    return this.step().contract === "jacks_ladder";
  }

  private async runStep() {
    const token = ++this.token;
    this.awaiting = false;
    clearTimeout(this.idleTimer);
    const lesson = this.lesson();
    const step = this.step();
    this.hands = step.hands.map((h) => [...h]);
    this.trick = (step.trick ?? []).map(([seat, card]) => ({ seat, card }));
    this.ladder = [...(step.ladder ?? [])];
    this.lastTrick = step.lastTrick ? { ...step.lastTrick, cards: [...step.lastTrick.cards] } : null;
    this.tricksWon = [...(step.tricksWon ?? [0, 0, 0, 0])];
    this.trickNo = step.trickNo ?? 1;
    this.scripts = [0, 1, 2, 3].map((s) => [...(step.script?.[s] ?? [])]);
    this.log = emptyLog();
    const after = this.trick.length ? (this.trick[this.trick.length - 1].seat + 1) % 4 : null;
    this.toPlay = step.task === "last" || step.task === "choose" ? null : (after ?? step.leader ?? HUMAN);
    this.view = {
      id: lesson.id,
      index: this.lessonIndex,
      total: LESSONS.length,
      title: lesson.title,
      chapter: t(`chapter.${lesson.chapter}` as "chapter.0"),
      step: this.stepIndex,
      steps: lesson.steps.length,
      status: "dealing",
      coach: step.coach,
      goal: step.goal,
      show: step.show,
      feedback: null,
      nudge: null,
      passing: null,
      choosing: null,
      watch: !!step.watch,
      complete: false,
    };
    this.host.show(this.view);
    play("shuffle");
    await this.host.table.render(this.model(false), { deal: true });
    if (token !== this.token) return;
    this.update({ status: step.watch ? "watching" : "playing", choosing: step.task === "choose" ? (step.remaining ?? []) : null });
    if (step.task === "last" || step.task === "choose") {
      this.armIdle(true);
      return;
    }
    await this.loop(token);
  }

  /** Plays scripted turns until the player must act or the step is over. */
  private async loop(token: number) {
    const step = this.step();
    while (token === this.token) {
      if (this.stepOver()) {
        this.finish(token);
        return;
      }
      const seat = this.toPlay!;
      if (seat === HUMAN && !step.watch) {
        const passing = this.isLadder() ? ladderPassing(this.hands[HUMAN], this.ladder) : null;
        this.awaiting = true;
        await this.host.table.render(this.model(true));
        // The player may already have played while the cards settled.
        if (token !== this.token || !this.awaiting) return;
        this.update({ passing });
        play("turn");
        this.armIdle(true);
        return;
      }
      await sleep(720 * this.host.pace());
      if (token !== this.token) return;
      const move = this.botMove(seat);
      if (move === "pass") await this.passes(seat);
      else await this.plays(seat, move);
    }
  }

  private stepOver(): boolean {
    const step = this.step();
    if (this.isLadder()) {
      // A ladder step ends when the player has made their moves and the bots
      // have nothing scripted left.
      const seat = this.toPlay;
      if (seat === null) return true;
      if (seat === HUMAN) return !step.watch && this.log.moves >= (step.humanMoves ?? 1);
      return this.scripts[seat].length === 0;
    }
    return this.log.tricks.length >= (step.tricks ?? 1) && this.trick.length === 0;
  }

  private legal(seat: Seat): Card[] {
    return this.isLadder() ? legalForLadder(this.hands[seat], this.ladder) : legalForTrick(this.hands[seat], this.trick);
  }

  /** A bot's move: its next scripted card if it may play it, else its lowest legal card. */
  private botMove(seat: Seat): Card | "pass" {
    const legal = this.legal(seat);
    const next = this.scripts[seat][0];
    if (next !== undefined && (next === "pass" ? !legal.length : legal.includes(next))) {
      this.scripts[seat].shift();
      return next;
    }
    if (!legal.length) return "pass";
    return [...legal].sort((a, b) => TRICK_ORDER.indexOf(rankOf(a)) - TRICK_ORDER.indexOf(rankOf(b)))[0];
  }

  private async humanPlays(card: Card) {
    const token = this.token;
    this.update({ passing: null });
    await this.plays(HUMAN, card);
    if (token !== this.token) return;
    await this.loop(token);
  }

  private async humanPasses() {
    const token = this.token;
    this.update({ passing: null });
    await this.passes(HUMAN);
    if (token !== this.token) return;
    await this.loop(token);
  }

  private async plays(seat: Seat, card: Card) {
    const token = this.token;
    this.hands[seat] = this.hands[seat].filter((c) => c !== card);
    this.log.plays.push({ seat, card });
    if (seat === HUMAN) {
      this.log.mine.push(card);
      this.log.moves++;
    }
    if (this.isLadder()) {
      this.ladder.push(card);
      this.host.table.lastLadderOrigin = this.host.table.seatAnchor(seat);
      const again = rankOf(card) === "A" && this.hands[seat].length > 0;
      this.toPlay = again ? seat : (seat + 1) % 4;
      play("play");
      await this.host.table.render(this.model(false));
      if (again) this.host.table.floatText(seat, t("float.again"), "#ffc23d", 28);
      return;
    }
    this.trick.push({ seat, card });
    this.toPlay = (seat + 1) % 4;
    play("play", { rate: 1 + 0.07 * (this.trick.length - 1) });
    await this.host.table.render(this.model(false));
    if (token !== this.token || this.trick.length < 4) return;
    await this.collect(token);
  }

  private async passes(seat: Seat) {
    play("pass");
    if (seat === HUMAN) this.log.moves++;
    this.host.table.floatText(seat, t("float.pass"), "#e9dcc0", 26);
    this.toPlay = (seat + 1) % 4;
    await this.host.table.render(this.model(false));
    await sleep(380 * this.host.pace());
  }

  /** Four cards down: the highest of the led suit takes them, and its points show. */
  private async collect(token: number) {
    const step = this.step();
    // A beat with all four cards in view, the winning one lifted, so the
    // player sees why it wins before the trick is collected.
    const winner = trickWinner(this.trick);
    await sleep(450 * this.host.pace());
    if (token !== this.token) return;
    this.host.table.pulse(this.trick.find((t) => t.seat === winner)!.card);
    await sleep(1100 * this.host.pace());
    if (token !== this.token) return;
    const cards = this.trick.map((t) => t.card);
    const leader = this.trick[0].seat;
    const points = trickPoints(step.contract ?? null, cards, this.trickNo === 8);
    this.log.tricks.push({ winner, cards, points });
    this.trick = [];
    this.lastTrick = { leader, winner, cards };
    this.tricksWon[winner]++;
    this.trickNo++;
    this.toPlay = winner;
    play(points >= 60 ? "penalty_big" : points > 0 ? "penalty" : "collect");
    this.host.table.impact(points);
    await this.host.table.render(this.model(false));
    if (token !== this.token) return;
    const who = winner === HUMAN ? t("you") : this.host.names()[winner];
    if (step.sweep) {
      // The sweep banner says it all.
    } else if (step.contract && step.contract !== "jacks_ladder") {
      this.host.table.floatText(winner, points > 0 ? `+${points}` : "0", points > 0 ? "#ff6b7a" : "#bfe8d0", 34);
    } else {
      this.host.table.floatText(winner, winner === HUMAN ? t("float.youTake") : t("float.takes", who), "#ffe39a", 26);
    }
    if (step.contract === "kill_the_king" && cards.includes("KH")) this.host.notice(`${t("gone.king")} · ${t("gone.stops")}`);
    if (step.contract === "cursed_eight" && cards.includes("8C")) this.host.notice(`${t("gone.eight")} · ${t("gone.stops")}`);
    if (step.sweep) {
      play("win");
      this.host.table.celebrate(winner);
      this.host.banner(t("banner.sweep", who, winner === HUMAN), t("banner.sweepLesson"));
    }
    await sleep(500 * this.host.pace());
  }

  private finish(token: number) {
    if (token !== this.token || !this.view) return;
    const step = this.step();
    const ok = step.watch || !step.check || step.check(this.log);
    const lesson = this.lesson();
    const last = this.stepIndex === lesson.steps.length - 1;
    const text = ok ? resolve(step.success, this.log, this.host.names()) : (step.fail ? step.fail(this.log, this.host.names()) : t("lesson.notQuite"));
    if (ok && last) {
      this.host.completed(lesson.id);
      const final = this.lessonIndex === LESSONS.length - 1;
      this.host.banner(final ? t("lesson.ready") : t("lesson.complete"), final ? t("lesson.allDone") : lesson.title);
    }
    play(ok ? (last ? "win" : "chime") : "penalty");
    this.update({ status: ok ? "success" : "fail", feedback: text, passing: null, nudge: null, complete: ok && last });
    void this.host.table.render(this.model(false));
  }

  // ---------- helpers ----------

  private model(myTurn: boolean): TableModel {
    const step = this.step();
    const playable = myTurn && this.toPlay === HUMAN && !step.watch ? this.legal(HUMAN) : null;
    return {
      human: HUMAN,
      names: this.host.names(),
      phase: "playing",
      contract: step.contract ?? null,
      master: step.master ?? HUMAN,
      dealer: 3,
      hand: [...this.hands[HUMAN]],
      handSizes: this.hands.map((h) => h.length),
      trick: [...this.trick],
      ladder: [...this.ladder],
      lastTrick: this.lastTrick ? { ...this.lastTrick, cards: [...this.lastTrick.cards] } : null,
      tricksWon: [...this.tricksWon],
      finished: [],
      totals: [0, 0, 0, 0],
      faces: this.host.faces(),
      marks: [null, null, null, null],
      toPlay: this.toPlay,
      playable,
      passing: null,
      hideMaster: step.master === undefined,
    };
  }

  private whyNot(card: Card): string {
    if (this.isLadder()) return t("why.noTouch", label(card));
    const led = this.trick[0]?.card;
    if (led) return t("why.led", SUIT_SYMBOL[suitOf(led)]);
    return t("why.cannot");
  }

  /** After a few idle seconds, the right card glows on its own. */
  private armIdle(on: boolean) {
    clearTimeout(this.idleTimer);
    if (!on) return;
    this.idleTimer = window.setTimeout(() => this.hint(), 7000);
  }

  private update(patch: Partial<LessonView>) {
    if (!this.view) return;
    this.view = { ...this.view, ...patch };
    this.host.show(this.view);
  }
}

function emptyLog(): StepLog {
  return { plays: [], mine: [], tricks: [], moves: 0, passed: false, tappedLast: false, chose: null };
}

function resolve(text: Step["success"], log: StepLog, names: string[]): string {
  return typeof text === "function" ? text(log, names) : text;
}

