// Runs a match: asks the engine for bot moves, turns events into animations
// and sounds, and exposes a snapshot for the React UI.
import { EngineClient } from "../engine/client";
import { OnlineClient, loadServerConfig, serverUrl, type Link } from "../engine/online";
import type {
  Draw,
  Action,
  Card,
  Contract,
  ContractInfo,
  DealSummary,
  EngineState,
  GameEvent,
  SavedGame,
  RoomInfo,
  Seat,
  ServerMsg,
  StepResult,
} from "../engine/protocol";
import { play, setVolume } from "../audio/sound";
import type { Table } from "../table/Table";
import { MARKS_FROM_DEAL, marksOf, type Mark } from "./marks";
import { cloneModel, modelFromView, passingFor, type LastTrick, type Passing, type TableModel } from "./model";
import { SUIT_SYMBOL, cardLabel, exhaustedSets, suitOf, type SuitLetter } from "./cards";
import { botNames, browserLang, gameDesc, gameName, loadScriptFonts, playerName, setLang, t, type Lang } from "../i18n";
import { Tutor, type LessonView } from "./tutor";
import { LESSONS } from "./lessons";
import { StatsKeeper, type MatchReport, type Stats } from "./stats";

export type Difficulty = "easy" | "medium" | "hard";
export type Speed = "slow" | "normal" | "fast";

export interface Settings {
  difficulty: Difficulty;
  speed: Speed;
  volume: number;
  muted: boolean;
  name: string;
  /** How pixelated the screen looks, 0 (crisp) to 4 (very coarse). */
  pixel: number;
  lang: Lang;
}

export interface DealResult {
  contract: Contract;
  master: Seat;
  points: number[];
  totals: number[];
  dealNumber: number;
  /** La Grande: the seat that took all 32 cards, if any. */
  sweptBy: Seat | null;
  /** Who landed exactly on 500, 1000 or 1500 and went back to 0, and from what. */
  resets: { seat: Seat; from: number }[];
  /** The crown and comet signs after this deal, by seat. */
  marks: (Mark | null)[];
}

/** Online play, as the screens need it. */
export interface OnlineView {
  link: Link;
  /** The seating, once in a room. */
  room: RoomInfo | null;
  /** When `room` arrived (ms), to count how long an absent player has been away. */
  receivedAt: number;
  /** A room code from an invite link, to prefill the form. */
  code: string;
  /** A request on its way, so its button can wait. */
  pending: "create" | "join" | "rejoin" | null;
}

export interface Banner {
  id: number;
  title: string;
  sub?: string;
}

export interface Snapshot {
  ready: boolean;
  error: string | null;
  screen: "menu" | "game" | "learn" | "lesson" | "stats" | "online";
  /** The player's seat: 0 offline, wherever the room put them online. */
  me: Seat;
  /** Set while playing with friends. */
  online: OnlineView | null;
  contracts: ContractInfo[];
  state: EngineState | null;
  names: string[];
  choosing: boolean;
  /** In Jack's Ladder: "must" when no card fits, "may" when only aces fit. */
  passing: Passing;
  /** True while the opening draw for the first master is on the table. */
  drawing: boolean;
  /** The last trick, shown enlarged after the player clicks it. */
  viewingTrick: LastTrick | null;
  dealResult: DealResult | null;
  matchEnd: { totals: number[]; winners: Seat[] } | null;
  banner: Banner | null;
  toast: { id: number; text: string } | null;
  /** A short table announcement, such as "No more queens". */
  notice: { id: number; text: string; duration: number } | null;
  settings: Settings;
  hasSave: boolean;
  modelLoaded: boolean;
  busy: boolean;
  /** The lesson being played, if any. */
  lesson: LessonView | null;
  /** Ids of the lessons finished at least once. */
  lessonsDone: string[];
  /** The player's record and achievements. */
  stats: Stats;
  /** An achievement just unlocked, shown for a few seconds. */
  unlock: { id: number; achievement: string; duration: number } | null;
  /** The finished match seen through the player's record. */
  matchReport: MatchReport | null;
}

const SAVE_KEY = "lagrande.save.v1";
const SETTINGS_KEY = "lagrande.settings.v1";
const LESSONS_KEY = "lagrande.lessons.v1";

function loadLessonsDone(): string[] {
  try {
    const ids = JSON.parse(localStorage.getItem(LESSONS_KEY) ?? "[]");
    return Array.isArray(ids) ? ids.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
}
const SESSION_KEY = "lagrande.online.v1";

/** The room and seat token kept for a reload or a lost connection. */
interface OnlineSession {
  room: string;
  token: string;
}

function loadSession(): OnlineSession | null {
  try {
    const s = JSON.parse(localStorage.getItem(SESSION_KEY) ?? "null");
    return s && typeof s.room === "string" && typeof s.token === "string" ? s : null;
  } catch {
    return null;
  }
}

const SPEED = {
  slow: { table: 1.4, bot: 1100, trick: 1400, banner: 1700 },
  normal: { table: 1, bot: 650, trick: 900, banner: 1300 },
  fast: { table: 0.6, bot: 300, trick: 500, banner: 900 },
} as const;

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

function loadSettings(): Settings {
  // The language follows the browser until the player picks one.
  const defaults: Settings = { difficulty: "medium", speed: "normal", volume: 0.8, muted: false, name: "", pixel: 2, lang: browserLang() };
  let s = defaults;
  try {
    s = { ...defaults, ...JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? "{}") };
  } catch {
    // keep the defaults
  }
  // Older saves stored the English default as the name; an empty name now
  // shows "You" in the player's language.
  if (s.name === "You") s.name = "";
  setLang(s.lang);
  return s;
}

export class Controller {
  private engine = new EngineClient();
  private listeners = new Set<() => void>();
  private model: TableModel | null = null;
  private continueResolve: (() => void) | null = null;
  private runToken = 0;
  private bannerId = 0;
  private toastId = 0;
  /** Cards collected in tricks this deal, and penalty sets already announced as gone. */
  private collected = new Set<Card>();
  private announced = new Set<string>();
  private sweptBy: Seat | null = null;
  snap: Snapshot = {
    ready: false,
    error: null,
    screen: "menu",
    me: 0,
    online: null,
    contracts: [],
    state: null,
    names: [],
    choosing: false,
    passing: null,
    drawing: false,
    viewingTrick: null,
    dealResult: null,
    matchEnd: null,
    banner: null,
    toast: null,
    notice: null,
    settings: loadSettings(),
    hasSave: !!localStorage.getItem(SAVE_KEY),
    modelLoaded: false,
    busy: false,
    lesson: null,
    lessonsDone: loadLessonsDone(),
    stats: null as unknown as Stats,
    unlock: null,
    matchReport: null,
  };
  private tutor: Tutor;
  private keeper = new StatsKeeper();
  /** The record to update: offline matches only. */
  private get record(): StatsKeeper | null {
    return this.online ? null : this.keeper;
  }
  private get me(): Seat {
    return this.snap.me;
  }
  private online: OnlineClient | null = null;
  /** Steps from the server not animated yet, and the loop waiting for one. */
  private inbox: ServerMsg[] = [];
  private wake: (() => void) | null = null;
  /** Our own action is on its way to the server. */
  private awaitingMine = false;
  private replies = new Map<"hint" | "history", (msg: ServerMsg) => void>();
  private unlockQueue: string[] = [];
  private unlockId = 0;

  constructor(private table: Table) {
    table.setHandlers({
      onCardTap: (card, playable) => (this.snap.screen === "lesson" ? this.tutor.tap(card) : this.tapCard(card, playable)),
      onLastTrickTap: () => this.viewLastTrick(),
    });
    this.tutor = new Tutor({
      table,
      names: () => this.snap.names.length ? this.snap.names : this.namesFor(),
      show: (lesson) => this.set({ lesson, passing: lesson?.passing ?? null }),
      notice: (text, duration) => this.notice(text, duration),
      banner: (title, sub) => this.showBanner(title, sub),
      pace: () => SPEED[this.snap.settings.speed].table,
      completed: (id) => {
        if (this.snap.lessonsDone.includes(id)) return;
        const lessonsDone = [...this.snap.lessonsDone, id];
        localStorage.setItem(LESSONS_KEY, JSON.stringify(lessonsDone));
        this.set({ lessonsDone });
        this.announce(this.keeper.lessons(lessonsDone.length));
      },
    });
    this.snap.stats = this.keeper.stats;
    // Lessons finished before the achievements existed still count.
    this.announce(this.keeper.lessons(this.snap.lessonsDone.length));
  }

  // --- stats and achievements ---

  openStats() {
    play("click");
    this.leaveTable();
    this.set({ screen: "stats", stats: { ...this.keeper.stats } });
  }

  resetStats() {
    this.keeper.reset();
    this.set({ stats: { ...this.keeper.stats } });
  }

  /** Shows newly unlocked achievements one after another. */
  private announce(ids: string[]) {
    this.set({ stats: { ...this.keeper.stats } });
    if (!ids.length) return;
    const idle = this.unlockQueue.length === 0 && !this.snap.unlock;
    this.unlockQueue.push(...ids);
    if (idle) this.nextUnlock();
  }

  private nextUnlock() {
    const achievement = this.unlockQueue.shift();
    if (!achievement) {
      this.set({ unlock: null });
      return;
    }
    const id = ++this.unlockId;
    // A long queue (a first match can unlock many) moves faster.
    const duration = this.unlockQueue.length >= 3 ? 2200 : this.unlockQueue.length ? 3000 : 4200;
    play("win");
    this.set({ unlock: { id, achievement, duration } });
    setTimeout(() => {
      if (this.snap.unlock?.id === id) this.nextUnlock();
    }, duration);
  }

  // --- lessons ---

  /** The lessons map. */
  openLearn() {
    this.leaveTable();
    this.set({ screen: "learn" });
  }

  startLesson(index: number) {
    this.runToken++;
    this.continueResolve?.();
    this.continueResolve = null;
    play("click");
    this.set({ screen: "lesson", names: this.namesFor(), state: null, dealResult: null, matchEnd: null, choosing: false, drawing: false, viewingTrick: null, busy: false });
    document.documentElement.dataset.lesson = "";
    this.table.refit();
    this.tutor.start(index);
  }

  /** The first lesson not yet finished, or the first. */
  nextLessonIndex(): number {
    const i = LESSONS.findIndex((l) => !this.snap.lessonsDone.includes(l.id));
    return i < 0 ? 0 : i;
  }

  lessonNext() {
    play("click");
    const v = this.snap.lesson;
    if (!v) return;
    if (v.complete) {
      if (v.index + 1 < v.total) this.startLesson(v.index + 1);
      else this.openLearn();
    } else this.tutor.next();
  }

  lessonRetry() {
    play("click");
    this.tutor.retry();
  }

  lessonHint() {
    this.tutor.hint();
  }

  lessonChoose(contract: Contract) {
    this.tutor.choose(contract);
  }

  /** Leaves the lessons for a first real match against the gentlest bots. */
  playAfterLessons() {
    this.updateSettings({ difficulty: "easy" });
    this.leaveTable();
    void this.newMatch();
  }

  private leaveTable() {
    this.tutor.stop();
    delete document.documentElement.dataset.lesson;
    this.table.refit();
    this.table.clear();
    this.table.menu();
  }

  // --- store plumbing for React's useSyncExternalStore ---
  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };
  getSnapshot = () => this.snap;
  private set(patch: Partial<Snapshot>) {
    this.snap = { ...this.snap, ...patch };
    this.listeners.forEach((fn) => fn());
  }

  async init() {
    try {
      await Promise.all([this.engine.init(), loadServerConfig()]);
      const contracts = await this.engine.contracts();
      this.applySettings(this.snap.settings);
      this.set({ ready: true, contracts, modelLoaded: this.engine.model !== null });
      // An invite link, or a seat kept from before a reload, opens online play.
      const code = new URLSearchParams(location.search).get("room")?.trim().toUpperCase() ?? "";
      const session = loadSession();
      if (code && session && session.room !== code) localStorage.removeItem(SESSION_KEY);
      if (code || loadSession()) this.openOnline(code);
    } catch (e) {
      this.set({ error: e instanceof Error ? e.message : String(e) });
    }
  }

  get speed() {
    return SPEED[this.snap.settings.speed];
  }

  updateSettings(patch: Partial<Settings>) {
    const settings = { ...this.snap.settings, ...patch };
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    this.applySettings(settings);
    if (patch.lang || patch.name !== undefined) {
      // The names and the table's labels are in the language too.
      const names = !this.snap.names.length ? [] : this.online ? this.onlineNames(this.snap.online?.room ?? null) : [playerName(settings.name), ...botNames()];
      this.set({ settings, names });
      if (this.snap.screen === "lesson") this.tutor.relabel();
      // The table paints its words on a canvas: redraw them once the fonts are in.
      void loadScriptFonts().then(() => {
        if (patch.lang) this.table.relabel();
        if (this.model) {
          this.model = { ...this.model, names };
          void this.table.render(this.model);
        }
      });
      return;
    }
    this.set({ settings });
  }

  private applySettings(s: Settings) {
    setLang(s.lang);
    setVolume(s.volume, s.muted);
    this.table.speed = SPEED[s.speed].table;
    this.table.setPixelLevel(s.pixel);
    document.documentElement.dataset.pixel = String(s.pixel);
  }

  /** Every level also goes after the leader, the player on form and the master ("target:"). */
  private botsFor(d: Difficulty): string {
    if (d === "easy") return "target:heuristic";
    if (d === "hard") return "target:ismcts:2000";
    return this.engine.model ? "target:nn" : "target:ismcts:200";
  }

  private namesFor(): string[] {
    return [playerName(this.snap.settings.name), ...botNames()];
  }

  // --- match lifecycle ---

  async newMatch() {
    this.leaveOnline();
    this.set({ me: 0 });
    const bot = this.botsFor(this.snap.settings.difficulty);
    const seed = (Math.random() * 2 ** 32) >>> 0;
    // Everyone draws a card; the highest becomes the first master.
    this.keeper.startMatch(this.snap.settings.difficulty);
    const draw = await this.engine.draw(seed);
    const state = await this.engine.newMatch(seed, this.me, ["human", bot, bot, bot], draw.master);
    await this.begin(state, draw);
  }

  async resume() {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return;
    this.leaveOnline();
    this.set({ me: 0 });
    try {
      const saved = JSON.parse(raw) as SavedGame;
      // Saves from before the bots learned to target name them without "target:".
      const plain = saved.bots.map((b) => b.replace(/^target:/, "")).map((b) => (b === "nn" && !this.engine.model ? "ismcts:200" : b));
      saved.bots = plain.map((b) => (/^(heuristic|nn|ismcts)/.test(b) ? `target:${b}` : b));
      const state = await this.engine.restore(saved);
      const bot = plain[1] ?? "";
      this.keeper.resumeMatch(bot === "heuristic" ? "easy" : bot.startsWith("ismcts:2000") ? "hard" : "medium");
      await this.begin(state);
    } catch (e) {
      localStorage.removeItem(SAVE_KEY);
      this.set({ hasSave: false });
      this.toast(t("toast.resume", e instanceof Error ? e.message : String(e)));
    }
  }

  private async begin(state: EngineState, draw?: Draw) {
    const token = ++this.runToken;
    this.collected.clear();
    this.announced.clear();
    this.table.clear();
    this.set({
      screen: "game",
      state,
      names: this.online ? this.onlineNames(this.snap.online?.room ?? null) : this.namesFor(),
      dealResult: null,
      matchEnd: this.online ? this.finalScores(state) : null,
      matchReport: null,
      choosing: false,
      passing: null,
      busy: true,
      // Set with the screen, so no frame shows the master before the draw names one.
      drawing: !!draw,
    });
    this.model = modelFromView(state.view, this.snap.names);
    if (draw) {
      play("shuffle");
      await this.table.playDraw(draw.rounds, draw.master, this.snap.names, this.me, this.online ? 6000 : 0);
      if (token !== this.runToken) return;
      this.set({ drawing: false });
      const ties = draw.rounds.length - 1;
      this.showBanner(
        t("draw.highest", this.who(draw.master), draw.master === this.me),
        t("draw.first", this.who(draw.master), draw.master === this.me, ties),
      );
      await sleep(this.speed.banner);
      if (token !== this.runToken) return;
    }
    play("shuffle");
    await sleep(250);
    this.dealSounds();
    await this.table.render(this.model, { deal: true });
    if (token !== this.runToken) return;
    await (this.online ? this.runOnline(token) : this.run(token));
  }

  toMenu() {
    this.leaveOnline();
    this.runToken++;
    this.continueResolve?.();
    this.continueResolve = null;
    this.leaveTable();
    this.set({ screen: "menu", state: null, dealResult: null, matchEnd: null, choosing: false, passing: null, drawing: false, viewingTrick: null, busy: false, hasSave: !!localStorage.getItem(SAVE_KEY) });
  }

  /** Plays bot turns until it is the human's turn or the match ends. */
  private async run(token: number) {
    while (token === this.runToken) {
      const state = this.snap.state!;
      if (state.finished) {
        this.set({ busy: false });
        return;
      }
      if (state.current_player === this.me) {
        const view = state.view;
        const choosing = view.phase === "choosing_contract";
        const passing = choosing ? null : passingFor(view);
        this.model = modelFromView(view, this.snap.names);
        await this.table.render(this.model);
        this.set({ busy: false, choosing, passing });
        play("turn");
        return;
      }
      await sleep(this.speed.bot);
      if (token !== this.runToken) return;
      const step = await this.engine.botStep();
      if (token !== this.runToken) return;
      await this.process(step, token);
    }
  }

  private async process(step: StepResult, token: number) {
    for (const ev of step.events) {
      if (token !== this.runToken) return;
      await this.animate(ev, step.state);
    }
    if (token !== this.runToken) return;
    this.set({ state: step.state });
    this.model = modelFromView(step.state.view, this.snap.names);
    this.save();
  }

  private async save() {
    if (this.online) return;
    if (this.snap.state?.finished) {
      localStorage.removeItem(SAVE_KEY);
      return;
    }
    const saved = await this.engine.save();
    localStorage.setItem(SAVE_KEY, JSON.stringify(saved));
  }

  private dealSounds() {
    for (let i = 0; i < 32; i++) setTimeout(() => play("deal"), i * 35 * this.speed.table);
  }

  private async animate(ev: GameEvent, finalState: EngineState) {
    const m = cloneModel(this.model!);
    const names = this.snap.names;
    switch (ev.event) {
      case "hands_dealt": {
        this.model = modelFromView(finalState.view, names);
        play("shuffle");
        await sleep(300);
        this.dealSounds();
        await this.table.render(this.model, { deal: true });
        return;
      }
      case "contract_chosen": {
        this.collected.clear();
        this.announced.clear();
        m.contract = ev.contract;
        m.phase = "playing";
        this.record?.contract(ev.contract, ev.master, m.hand);
        this.model = m;
        play("choose");
        this.showBanner(gameName(ev.contract), t("banner.chooses", this.who(ev.master), ev.master === this.me, gameDesc(ev.contract)));
        await this.table.render(m);
        await sleep(this.speed.banner);
        // La Grande carries the one big reward: say it at the start of the deal.
        if (ev.contract === "la_grande") {
          this.notice(t("notice.sweep", ev.master === this.me), 6000);
        }
        return;
      }
      case "card_played": {
        if (ev.seat === this.me) m.hand = m.hand.filter((c) => c !== ev.card);
        else m.handSizes[ev.seat] = Math.max(0, m.handSizes[ev.seat] - 1);
        if (ev.seat === this.me) m.handSizes[this.me] = m.hand.length;
        if (m.contract === "jacks_ladder") {
          this.announce(this.record?.ladderCard(ev.seat, ev.card) ?? []);
          m.ladder.push(ev.card);
          this.table.lastLadderOrigin = this.table.seatAnchor(ev.seat);
        } else m.trick.push({ seat: ev.seat, card: ev.card });
        m.playable = null;
        // In Jack's Ladder an ace earns another turn, unless it was the last card.
        const again = m.contract === "jacks_ladder" && ev.card.startsWith("A") && m.handSizes[ev.seat] > 0;
        m.toPlay = again ? ev.seat : (ev.seat + 1) % 4;
        if (again) this.table.floatText(ev.seat, t("float.again"), "#ffc23d", 28);
        this.model = m;
        // Each card of a trick lands a little higher in pitch.
        play("play", { rate: 1 + 0.07 * (m.contract === "jacks_ladder" ? 0 : m.trick.length - 1) });
        await this.table.render(m);
        return;
      }
      case "passed": {
        play("pass");
        this.table.floatText(ev.seat, t("float.pass"), "#e9dcc0", 26);
        m.toPlay = (ev.seat + 1) % 4;
        this.model = m;
        await this.table.render(m);
        await sleep(this.speed.bot * 0.6);
        return;
      }
      case "player_finished": {
        m.finished.push(ev.seat);
        this.model = m;
        play("chime");
        this.table.floatText(ev.seat, t("float.out", ev.place === 0, ev.points), "#bfe8d0", 30);
        await this.table.render(m);
        await sleep(this.speed.trick);
        return;
      }
      case "trick_completed": {
        await sleep(this.speed.trick);
        const t = ev.trick;
        m.trick = [];
        // Only the last trick stays visible; the points stay secret until the deal ends.
        m.lastTrick = { leader: t.leader, winner: t.winner, cards: [...t.cards] };
        m.tricksWon[t.winner] += 1;
        this.record?.trick(t);
        m.toPlay = t.winner;
        this.model = m;
        play(t.points >= 60 ? "penalty_big" : t.points > 0 ? "penalty" : "collect");
        this.table.impact(t.points);
        for (const c of t.cards) this.collected.add(c);
        const gone = exhaustedSets(m.contract, this.collected, this.announced);
        if (gone.length) this.notice(gone.join(" · "));
        await this.table.render(m);
        return;
      }
      case "took_everything": {
        this.sweptBy = ev.seat;
        play("win");
        this.table.celebrate(ev.seat);
        this.showBanner(
          t("banner.sweep", this.who(ev.seat), ev.seat === this.me),
          t("banner.sweepSub", ev.points),
        );
        await sleep(this.speed.banner);
        return;
      }
      case "deal_ended": {
        const resets = ev.resets.map((seat) => ({ seat, from: m.totals[seat] + ev.points[seat] }));
        m.totals = [...ev.totals];
        m.marks = marksOf(finalState.view);
        m.toPlay = null;
        this.model = m;
        await this.table.render(m);
        await sleep(400);
        const view = finalState.view;
        const result: DealResult = {
          contract: ev.contract,
          master: m.master,
          points: ev.points,
          totals: ev.totals,
          dealNumber: view.deals_played,
          sweptBy: this.sweptBy,
          resets,
          marks: m.marks,
        };
        this.announce(this.record?.dealEnded(ev.contract, ev.points, ev.totals, view.deals_played, m.master, this.sweptBy) ?? []);
        this.sweptBy = null;
        const humanPts = ev.points[this.me];
        play(ev.resets.includes(this.me) || humanPts < 0 || (humanPts === 0 && ev.contract !== "jacks_ladder") ? "chime" : humanPts > 0 ? "penalty" : "collect");
        await new Promise<void>((resolve) => {
          this.continueResolve = resolve;
          this.set({ dealResult: result });
        });
        this.set({ dealResult: null });
        // Say what the signs mean when they first appear.
        if (view.deals_played === MARKS_FROM_DEAL) this.notice(t("notice.marks"), 7000);
        return;
      }
      case "master_changed": {
        m.master = ev.master;
        this.model = m;
        this.showBanner(t("banner.master", this.who(ev.master), ev.master === this.me), t("banner.masterSub"));
        await sleep(this.speed.banner);
        return;
      }
      case "match_ended": {
        // Matches with friends are not counted in the record (yet).
        const { unlocked, report } = this.record?.matchEnded(ev.totals, ev.winners) ?? { unlocked: [], report: null };
        this.set({ matchEnd: { totals: ev.totals, winners: ev.winners }, matchReport: report });
        this.announce(unlocked);
        localStorage.removeItem(SAVE_KEY);
        // The final screen plays the win or lose sound when it crowns the king.
        return;
      }
    }
  }

  private who(seat: Seat): string {
    return seat === this.me ? t("you") : this.snap.names[seat];
  }

  private showBanner(title: string, sub?: string) {
    const id = ++this.bannerId;
    this.set({ banner: { id, title, sub } });
    setTimeout(() => {
      if (this.snap.banner?.id === id) this.set({ banner: null });
    }, this.speed.banner + 600);
  }

  notice(text: string, duration = 3200) {
    const id = ++this.toastId;
    play("chime");
    this.set({ notice: { id, text, duration } });
    setTimeout(() => {
      if (this.snap.notice?.id === id) this.set({ notice: null });
    }, duration);
  }

  toast(text: string) {
    const id = ++this.toastId;
    this.set({ toast: { id, text } });
    setTimeout(() => {
      if (this.snap.toast?.id === id) this.set({ toast: null });
    }, 2600);
  }

  // --- human actions ---

  private async human(action: Action) {
    if (this.snap.busy || this.snap.state?.current_player !== this.me) return;
    const token = this.runToken;
    this.set({ busy: true, choosing: false, passing: null });
    if (this.online) {
      // The server answers with the step, which the online loop animates.
      this.awaitingMine = true;
      this.online.send({ type: "act", action });
      return;
    }
    let step: StepResult;
    try {
      step = await this.engine.act(action);
    } catch (e) {
      this.set({ busy: false });
      this.toast(e instanceof Error ? e.message : String(e));
      return;
    }
    await this.process(step, token);
    await this.run(token);
  }

  chooseContract(contract: Contract) {
    play("click");
    return this.human({ type: "choose_contract", value: contract });
  }

  pass() {
    if (this.snap.screen === "lesson") return this.tutor.pass();
    return this.human({ type: "pass" });
  }

  viewLastTrick() {
    if (this.snap.screen === "lesson") this.tutor.tapLastTrick();
    const t = this.snap.screen === "lesson" ? this.tutor.shownTrick : this.model?.lastTrick;
    if (!t) return;
    play("click");
    this.set({ viewingTrick: { ...t, cards: [...t.cards] } });
  }

  closeTrick() {
    if (this.snap.viewingTrick) this.set({ viewingTrick: null });
  }

  private tapCard(card: Card, playable: boolean) {
    const state = this.snap.state;
    if (!state || this.snap.busy) return;
    if (state.current_player !== this.me || state.view.phase !== "playing") {
      this.toast(state.view.phase === "choosing_contract" && state.view.master === this.me ? t("toast.chooseFirst") : t("toast.wait"));
      return;
    }
    if (!playable) {
      this.table.shakeCard(card);
      this.toast(this.whyIllegal(card));
      return;
    }
    this.human({ type: "play_card", value: card });
  }

  private whyIllegal(card: Card): string {
    const view = this.snap.state!.view;
    if (view.contract === "jacks_ladder") {
      return passingFor(view) === "must"
        ? t("why.mustPass")
        : t("why.noFit", cardLabel(card));
    }
    const led = view.current_trick[0]?.[1];
    if (led) {
      const s = suitOf(led) as SuitLetter;
      return t("why.follow", SUIT_SYMBOL[s]);
    }
    return t("why.cannot");
  }

  async hint() {
    const state = this.snap.state;
    if (!state || this.snap.busy || state.current_player !== this.me) return;
    if (this.online) {
      this.replies.set("hint", (msg) => msg.type === "hint" && this.showHint(msg.action));
      this.online.send({ type: "hint" });
      return;
    }
    const action = await this.engine.hint();
    this.record?.hint();
    this.showHint(action);
  }

  private showHint(action: Action) {
    if (action.type === "play_card") this.table.pulse(action.value);
    else if (action.type === "choose_contract") {
      this.toast(t("suggest", gameName(action.value)));
    } else this.toast(t("suggest.pass"));
  }

  continueDeal() {
    play("click");
    this.continueResolve?.();
    this.continueResolve = null;
  }

  history(): Promise<DealSummary[]> {
    const online = this.online;
    if (online) {
      return new Promise((resolve) => {
        this.replies.set("history", (msg) => resolve(msg.type === "history" ? msg.deals : []));
        online.send({ type: "history" });
      });
    }
    return this.engine.history();
  }

  /** "Play again" at the end of a match: with friends, only the host starts it. */
  again() {
    if (!this.online) return void this.newMatch();
    if (this.snap.online?.room?.host === this.me) this.online.send({ type: "start" });
  }

  // --- online play ---

  /** Opens the friends screen. A code from an invite link is filled in. */
  openOnline(code = "") {
    this.runToken++;
    this.leaveTable();
    this.set({
      screen: "online",
      online: { link: "connecting", room: null, receivedAt: 0, code, pending: loadSession() ? "rejoin" : null },
      state: null,
      dealResult: null,
      matchEnd: null,
    });
    this.online ??= new OnlineClient(serverUrl(), (m) => this.onServer(m), (link) => this.onLink(link));
  }

  retryOnline() {
    this.online?.retry();
  }

  /** Leaves the room and goes back to the menu. */
  leaveRoom() {
    play("click");
    this.toMenu();
  }

  createRoom() {
    const name = this.onlineName();
    if (!name || !this.online) return;
    play("click");
    this.patchOnline({ pending: "create" });
    this.online.send({ type: "create", name });
  }

  joinRoom(code: string) {
    const name = this.onlineName();
    const room = code.replace(/[\s-]/g, "").toUpperCase();
    if (!name || !this.online || !room) return;
    play("click");
    this.patchOnline({ pending: "join", code: room });
    this.online.send({ type: "join", room, name });
  }

  startOnline() {
    play("click");
    this.online?.send({ type: "start" });
  }

  /** Lets a bot play for a player who has been gone a while. */
  takeover(seat: Seat) {
    play("click");
    this.online?.send({ type: "takeover", seat });
  }

  async copyInvite() {
    const code = this.snap.online?.room?.room;
    if (!code) return;
    play("click");
    const link = `${location.origin}${location.pathname}?room=${code}`;
    try {
      await navigator.clipboard.writeText(link);
      this.toast(t("online.copied"));
    } catch {
      // No clipboard (a plain-http page on a phone): show the link instead.
      this.toast(link);
    }
  }

  /** The name friends will see. Online play needs a real one, not "You". */
  private onlineName(): string | null {
    const name = this.snap.settings.name.trim();
    if (!name || name === "You") {
      this.toast(t("online.needName"));
      return null;
    }
    return name;
  }

  private patchOnline(patch: Partial<OnlineView>) {
    if (this.snap.online) this.set({ online: { ...this.snap.online, ...patch } });
  }

  private onLink(link: Link) {
    this.patchOnline({ link });
    // Every (re)connection takes back the seat this browser holds, if any.
    const session = loadSession();
    if (link === "open" && session) {
      this.patchOnline({ pending: "rejoin" });
      this.online?.send({ type: "rejoin", room: session.room, token: session.token });
    }
  }

  private onServer(msg: ServerMsg) {
    switch (msg.type) {
      case "joined": {
        localStorage.setItem(SESSION_KEY, JSON.stringify({ room: msg.room, token: msg.token }));
        // The address now invites others to the same room.
        history.replaceState(null, "", `${location.pathname}?room=${msg.room}`);
        this.set({ me: msg.seat });
        this.patchOnline({ pending: null, code: msg.room });
        return;
      }
      case "room": {
        const { type: _, ...room } = msg;
        this.patchOnline({ room, receivedAt: Date.now() });
        if (this.snap.screen === "game") this.set({ names: this.onlineNames(room) });
        return;
      }
      case "started": {
        this.inbox = [];
        this.awaitingMine = false;
        void this.begin(msg.state, msg.draw);
        return;
      }
      case "step": {
        this.inbox.push(msg);
        this.nudge();
        return;
      }
      case "resume": {
        if (this.snap.screen === "game" && this.model) void this.resync(msg.state);
        else {
          this.inbox = [];
          this.awaitingMine = false;
          void this.begin(msg.state);
        }
        return;
      }
      case "hint":
      case "history": {
        const reply = this.replies.get(msg.type);
        this.replies.delete(msg.type);
        reply?.(msg);
        return;
      }
      case "left": {
        // The seat moved to another tab or window.
        this.toMenu();
        this.toast(t("online.elsewhere"));
        return;
      }
      case "error": {
        const text = t(`online.err.${msg.code}` as "online.err.no_room") ?? msg.message;
        const pending = this.snap.online?.pending;
        if (msg.code === "bad_token" || (pending === "rejoin" && msg.code === "no_room")) {
          // The seat is gone (the room expired or the match moved on without us).
          localStorage.removeItem(SESSION_KEY);
          history.replaceState(null, "", location.pathname);
          this.runToken++;
          this.leaveTable();
          this.set({ screen: "online", state: null, matchEnd: null, dealResult: null, me: 0 });
          this.patchOnline({ room: null, pending: null, code: "" });
        } else this.patchOnline({ pending: null });
        if (this.awaitingMine) {
          this.awaitingMine = false;
          this.nudge();
        }
        this.toast(text);
        return;
      }
      case "pong":
        return;
    }
  }

  private nudge() {
    const wake = this.wake;
    this.wake = null;
    wake?.();
  }

  /** Whether a bot plays this seat now, so its moves get the bots' pause. */
  private botSeat(seat: Seat): boolean {
    const s = this.snap.online?.room?.seats[seat];
    return !s || s.kind === "bot" || s.standin;
  }

  /** Names by seat: the players' own, and bots named in this browser's language. */
  private onlineNames(room: RoomInfo | null): string[] {
    const bots = botNames();
    let k = 0;
    return [0, 1, 2, 3].map((seat) => {
      const s = room?.seats[seat];
      return s?.kind === "human" && s.name ? s.name : bots[k++ % bots.length];
    });
  }

  /** A finished match's standings, for a player who comes back after the end. */
  private finalScores(state: EngineState): Snapshot["matchEnd"] {
    if (!state.finished) return null;
    const totals = state.view.totals;
    const best = Math.min(...totals);
    return { totals, winners: [0, 1, 2, 3].filter((s) => totals[s] === best) };
  }

  /** Animates the server's steps as they come; asks for our move when it is ours. */
  private async runOnline(token: number) {
    let lastTurn = "";
    while (token === this.runToken) {
      const next = this.inbox.shift();
      if (next) {
        if (next.type !== "step") continue;
        if (next.seat === this.me) this.awaitingMine = false;
        else if (this.botSeat(next.seat)) {
          await sleep(this.speed.bot);
          if (token !== this.runToken) return;
        }
        await this.process(next, token);
        continue;
      }
      const state = this.snap.state!;
      if (state.finished) this.set({ busy: false });
      else if (state.current_player === this.me && !this.awaitingMine) {
        const view = state.view;
        const choosing = view.phase === "choosing_contract";
        const passing = choosing ? null : passingFor(view);
        this.model = modelFromView(view, this.snap.names);
        await this.table.render(this.model);
        if (token !== this.runToken) return;
        this.set({ busy: false, choosing, passing });
        const turn = `${view.deals_played}:${view.phase}:${view.moves.length}`;
        if (turn !== lastTurn) play("turn");
        lastTurn = turn;
      } else this.set({ busy: true });
      await new Promise<void>((resolve) => (this.wake = resolve));
    }
  }

  /** Back after a lost connection: show the match as it stands, without dealing again. */
  private async resync(state: EngineState) {
    const token = ++this.runToken;
    this.continueResolve?.();
    this.continueResolve = null;
    this.inbox = [];
    this.awaitingMine = false;
    this.set({ state, dealResult: null, choosing: false, passing: null, busy: true, drawing: false, matchEnd: this.finalScores(state) });
    this.model = modelFromView(state.view, this.snap.names);
    await this.table.render(this.model);
    if (token === this.runToken) await this.runOnline(token);
  }

  /** Closes the connection and forgets the room. */
  private leaveOnline() {
    if (!this.online) return;
    this.online.send({ type: "leave" });
    this.online.close();
    this.online = null;
    localStorage.removeItem(SESSION_KEY);
    this.inbox = [];
    this.awaitingMine = false;
    this.replies.clear();
    this.nudge();
    if (location.search) history.replaceState(null, "", location.pathname);
    this.set({ online: null, me: 0 });
  }
}
