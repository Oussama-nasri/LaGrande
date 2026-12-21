// Runs a match: asks the engine for bot moves, turns events into animations
// and sounds, and exposes a snapshot for the React UI.
import { EngineClient } from "../engine/client";
import { OnlineClient, loadServerConfig, serverUrl, type Link } from "../engine/online";
import type {
  ChatLine,
  Draw,
  Action,
  Card,
  Contract,
  ContractInfo,
  DealSummary,
  EngineState,
  GameEvent,
  PlayerView,
  SavedGame,
  RoomInfo,
  Seat,
  ServerMsg,
  StepResult,
} from "../engine/protocol";
import { play, setVolume } from "../audio/sound";
import { music } from "../audio/music";
import type { Table } from "../table/Table";
import { MARKS_FROM_DEAL, marksOf, type Mark } from "./marks";
import { cloneModel, modelFromView, passingFor, progressOf, type LastTrick, type Passing, type TableModel } from "./model";
import { SUIT_SYMBOL, cardLabel, exhaustedSets, suitOf, type SuitLetter } from "./cards";
import { botNames, browserLang, gameDesc, gameName, loadScriptFonts, playerName, setLang, t, t as tr, type Lang } from "../i18n";
import { cardCost, gentleGame, lineOf, strongest, type Help, type LineView } from "./aids";
import { CoachKeeper, pickLesson, reviewDeal, type CoachState, type Moment } from "./coach";
import { GUIDE_DEALS, JOURNEY, guideTip, type GuideView, type Took } from "./guide";
import { fill, trialWords } from "../i18n/journey";
import { Tutor, type LessonView } from "./tutor";
import { LESSONS } from "./lessons";
import { Characters, TEMPERS, forget, loadPast, remember, rivalsAt, thinking, type Past, type Remark } from "./rivals";
import type { Rival, Who } from "../ui/faces";
import { decode } from "../ui/avatar";
import { LINES, REACTIONS, REACT_GAP_MS } from "./reactions";
import { reactWords } from "../i18n/react";
import { StatsKeeper, type MatchReport, type Stats } from "./stats";

export type Difficulty = "easy" | "medium" | "hard";
export type Speed = "slow" | "normal" | "fast";

export interface Settings {
  difficulty: Difficulty;
  speed: Speed;
  volume: number;
  /** The music's own volume, 0 (off) to 1; the volume and the sound switch apply on top. */
  music: number;
  muted: boolean;
  name: string;
  /** The code of the face the player made (see ui/avatar.ts), or empty. */
  face: string;
  /** How pixelated the screen looks, 0 (crisp) to 4 (very coarse). */
  pixel: number;
  /** The default look became softer once; see loadSettings. */
  softened: boolean;
  /** The rivals talk during the game. */
  talk: boolean;
  lang: Lang;
  /** Past the welcome: they played the guided game, or said they know the game. */
  met: boolean;
  /** The opening story (ui/story.tsx) has been seen or skipped: it plays once. */
  told: boolean;
  /** Card help on the table: arrows, the winning card, the line of strength. */
  help: Help;
  /** Games already introduced, so each is explained once. */
  seen: Contract[];
  /** Full help has already stepped back to light once. */
  faded: boolean;
}

export interface DealResult {
  contract: Contract;
  master: Seat;
  points: number[];
  totals: number[];
  dealNumber: number;
  /** How many deals the match has: 32 or 4. */
  totalDeals: number;
  /** La Grande: the seat that took all 32 cards, if any. */
  sweptBy: Seat | null;
  /** Who landed exactly on 500, 1000 or 1500 and went back to 0, and from what. */
  resets: { seat: Seat; from: number }[];
  /** The crown and comet signs after this deal, by seat. */
  marks: (Mark | null)[];
  /** What the owl has to say about this deal, with card help on. */
  advice: Advice | null;
  /** A rival's word on it. */
  word: Remark | null;
}

/** A rival's speech bubble over the table, with the tip of its tail. */
export interface Speech extends Omit<Remark, "who"> {
  id: number;
  spot: { x: number; y: number; side: "under" | "beside" | "over"; room: number };
  duration: number;
}

/** The owl's word after a deal: one thing at a time. */
export interface Advice {
  moment: Moment | null;
  /** The moment can still be played again. */
  rewind: boolean;
  /** A quick lesson worth taking now. `needed`: the player's games call for it. */
  lesson: { id: string; needed: boolean } | null;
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
  /** What was written in the room, oldest first. */
  chat: ChatLine[];
  /** Our own messages the server has not confirmed yet. */
  waiting: string[];
  /** Messages that came while the chat was closed. */
  unread: number;
  /** The chat is open over a match (in the waiting room it always shows). */
  chatOpen: boolean;
}

/** Longest message, as on the server. */
export const MAX_TEXT = 140;
/** Messages kept on the page. */
const CHAT_SHOWN = 60;
/** This many messages in this time (ms); the server allows one more. */
const CHAT_BURST = 5, CHAT_WINDOW_MS = 10_000;
/** A bubble has room for this many characters; the chat has the rest. */
const BUBBLE_TEXT = 80;

export interface Banner {
  id: number;
  title: string;
  sub?: string;
  /** The game it announces: the banner wears its colours and its sign. */
  game?: Contract;
}

export interface Snapshot {
  ready: boolean;
  error: string | null;
  screen: "menu" | "game" | "learn" | "lesson" | "stats" | "online" | "warmup" | "setup";
  /** What follows the setup screen: the first cards, or the menu for those who know the game. */
  setupFor: "cards" | "menu";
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
  /** Counts taps on the player's own plate: each one opens the face maker. */
  faceAsked: number;
  /** Where the reaction picker opens from the player's plate, while it is open (online rooms). */
  reacting: Speech["spot"] | null;
  /** Friends' lines in the bubbles by their plates, one per seat at most. */
  reactions: Speech[];
  dealResult: DealResult | null;
  matchEnd: { totals: number[]; winners: Seat[]; word: Remark | null } | null;
  banner: Banner | null;
  toast: { id: number; text: string } | null;
  /** A short table announcement, such as "No more queens". */
  notice: { id: number; text: string; duration: number } | null;
  /** What a rival is saying right now, and how past matches against them went. */
  speech: Speech | null;
  past: Past[];
  settings: Settings;
  hasSave: boolean;
  modelLoaded: boolean;
  busy: boolean;
  /** The line of strength, while card help is on and a trick game is played. */
  line: LineView | null;
  /** A game being introduced to somebody who meets it for the first time. */
  intro: { contract: Contract; master: Seat } | null;
  /** While choosing a game with help on: the one that suits the hand. */
  suggested: Contract | null;
  /** The stars done for real, and what the player's games call for. */
  /** Where a lesson opened by the owl leads back to. */
  after: "match" | "play" | null;
  /** A guided deal of the introduction, while it is played. */
  guide: GuideView | null;
  /** The introduction opens at this game's page (back from a guided deal), or at
   * this page (back from Make it yours, on the first visit). */
  introAt: { game?: number; page?: number; again: boolean } | null;
  /** Make it yours has been shown in this introduction: it comes once, after part I. */
  setupSeen: boolean;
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
    // Only lessons that still exist count.
    return Array.isArray(ids) ? LESSONS.map((l) => l.id).filter((id) => ids.includes(id)) : [];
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

/** Milliseconds of the pauses at each speed; `table` scales every animation. */
export const SPEED = {
  slow: { table: 1.4, bot: 1100, trick: 1400, banner: 1700 },
  normal: { table: 1, bot: 650, trick: 900, banner: 1300 },
  fast: { table: 0.6, bot: 300, trick: 500, banner: 900 },
} as const;

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

function loadSettings(): Settings {
  // The language follows the browser until the player picks one.
  const defaults: Settings = { difficulty: "medium", speed: "normal", volume: 0.8, music: 0.5, muted: false, name: "", face: "", pixel: 1, softened: true, talk: true, lang: browserLang(), met: false, told: false, help: "full", seen: [], faded: false };
  let s = defaults;
  let softened = false;
  try {
    const stored = JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? "{}");
    softened = !!stored.softened;
    // Somebody who played before card help existed knows the cards: leave it off.
    const known = stored.met || [SAVE_KEY, LESSONS_KEY, "lagrande.stats.v1"].some((k) => localStorage.getItem(k));
    s = { ...defaults, ...(known ? { help: "off" as Help } : {}), ...stored };
  } catch {
    // keep the defaults
  }
  // Arcade was the default look before Soft: whoever still has it gets Soft once,
  // and can pick Arcade again.
  if (!softened && s.pixel === 2) s.pixel = 1;
  s.softened = true;
  // Older saves stored the English default as the name; an empty name now
  // shows "You" in the player's language.
  if (s.name === "You") s.name = "";
  setLang(s.lang);
  return s;
}

/** Finished matches before card help steps back from "full" to "light". */
const HELP_MATCHES = 4;

/** What a bot opens somebody's very first match with: one rule, no surprises. */
const FIRST_GAMES: Contract[] = ["diamond_rush", "ladies_night", "cursed_eight"];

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
    setupFor: "cards",
    me: 0,
    online: null,
    contracts: [],
    state: null,
    names: [],
    choosing: false,
    passing: null,
    drawing: false,
    viewingTrick: null,
    faceAsked: 0,
    reacting: null,
    reactions: [],
    dealResult: null,
    matchEnd: null,
    banner: null,
    toast: null,
    notice: null,
    speech: null,
    past: loadPast(),
    settings: loadSettings(),
    hasSave: !!localStorage.getItem(SAVE_KEY),
    modelLoaded: false,
    busy: false,
    line: null,
    intro: null,
    suggested: null,
    after: null,
    guide: null,
    introAt: null,
    setupSeen: false,
    lesson: null,
    lessonsDone: loadLessonsDone(),
    stats: null as unknown as Stats,
    unlock: null,
    matchReport: null,
  };
  private tutor: Tutor;
  private keeper = new StatsKeeper();
  /** The record to update: offline matches only, and not the guided game. */
  private get record(): StatsKeeper | null {
    return this.online || this.snap.guide ? null : this.keeper;
  }
  private owl = new CoachKeeper();
  private characters = new Characters({
    rivals: () => this.rivals,
    me: () => this.me,
    feel: (seat, mood, ms) => this.table.feel(seat, mood, ms),
    say: (remark, sure) => this.say(remark, sure),
    free: () => this.canTalk(),
  });
  /** Whether a rival may speak now: not over a picker, a result or the guided game. */
  private canTalk(): boolean {
    const { settings, screen, guide, intro, choosing, drawing, dealResult, matchEnd } = this.snap;
    return settings.talk && screen === "game" && !guide && !intro && !choosing && !drawing && !dealResult && !matchEnd;
  }
  private speechId = 0;
  /** The player took the lead in the deal just shown: a rival will mind. */
  private crowned = false;
  /** Where turning back time would lead: the match up to the round that hurt. */
  private rewindPoint: { saved: SavedGame; deal: DealSummary; moment: Moment; owl: CoachState } | null = null;
  private get me(): Seat {
    return this.snap.me;
  }

  // ---------- reactions between friends (online rooms) ----------

  private lastReact = 0;
  private pickerClosed = 0;
  private reactionId = 0;

  /** Online, the player's plate opens the reactions; elsewhere, the face maker. */
  private tapOwnPlate() {
    const live = !!this.online && this.snap.screen === "game" && !!this.snap.state;
    if (!live) return this.askFace();
    // The tap that closed the picker (outside it, on this very plate) does not open it again.
    if (this.snap.reacting || Date.now() - this.pickerClosed < 350) return;
    this.set({ reacting: this.table.speechSpot(this.me) });
  }

  /** From the keyboard (E): opens or closes the reactions, online only. */
  toggleReactions() {
    if (this.snap.reacting) this.closeReactions();
    else if (this.online && this.snap.screen === "game" && this.snap.state) this.set({ reacting: this.table.speechSpot(this.me) });
  }

  askFace() {
    this.set({ reacting: null, faceAsked: this.snap.faceAsked + 1 });
  }

  closeReactions() {
    if (!this.snap.reacting) return;
    this.pickerClosed = Date.now();
    this.set({ reacting: null });
  }

  /** The player reacts: on their own plate at once, on the others' a moment later. */
  react(id: number) {
    this.closeReactions();
    const now = Date.now();
    if (!this.online || now - this.lastReact < REACT_GAP_MS) return;
    this.lastReact = now;
    this.showReaction(this.me, id);
    this.online.send({ type: "react", react: id });
  }

  /** A face makes the gesture; a line also goes in a bubble by the plate, in a voice of its own. */
  private showReaction(seat: Seat, id: number) {
    const reaction = REACTIONS[id];
    if (!reaction || this.snap.screen !== "game") return;
    this.table.feel(seat, reaction.mood, 2800);
    const rate = 0.85 + seat * 0.14;
    if (!reaction.line) {
      play("click", { rate: rate * 1.3, volume: 0.35 });
      return;
    }
    const text = reactWords().lines[LINES.indexOf(id)];
    this.bubble(seat, text, 1600 + text.length * 50);
  }

  /** Words by a player's plate, in a voice of its own. A new bubble replaces their last one. */
  private bubble(seat: Seat, text: string, duration: number) {
    const rate = 0.85 + seat * 0.14;
    const key = ++this.reactionId;
    for (let i = 0; i < 2; i++) setTimeout(() => play("click", { rate: rate * (0.94 + Math.random() * 0.14), volume: 0.4 }), i * 85);
    const bubble: Speech = { seat, text, id: key, duration, spot: this.table.speechSpot(seat) };
    this.set({ reactions: [...this.snap.reactions.filter((r) => r.seat !== seat), bubble] });
    setTimeout(() => {
      if (this.snap.reactions.some((r) => r.id === key)) this.set({ reactions: this.snap.reactions.filter((r) => r.id !== key) });
    }, duration);
  }

  // ---------- the chat between friends (online rooms) ----------

  /** When our last messages went (ms), to stop a flood before the server does. */
  private said: number[] = [];

  /** The chat is in front of the player, so nothing in it is new to them. */
  private get reading(): boolean {
    return this.snap.screen === "online" || !!this.snap.online?.chatOpen;
  }

  toggleChat(open = !this.snap.online?.chatOpen) {
    const online = this.snap.online;
    if (!online?.room || open === online.chatOpen) return;
    play("click", { rate: open ? 1.2 : 0.9, volume: 0.4 });
    // The bubbles say what the open chat already shows.
    if (open) this.set({ reacting: null, reactions: [] });
    this.patchOnline({ chatOpen: open, unread: 0 });
  }

  /** Sends a message. False when it stays in the field: empty, or too many at once. */
  sendChat(draft: string): boolean {
    const text = draft.replace(/\s+/g, " ").trim().slice(0, MAX_TEXT);
    const online = this.snap.online;
    if (!text || !this.online || !online?.room) return false;
    const now = Date.now();
    this.said = this.said.filter((at) => now - at < CHAT_WINDOW_MS);
    if (this.said.length >= CHAT_BURST || online.waiting.length >= CHAT_BURST) {
      this.toast(t("online.err.too_fast"));
      return false;
    }
    this.said.push(now);
    this.patchOnline({ waiting: [...online.waiting, text] });
    // Without a connection it waits for the one that takes our seat back (see `catchUp`).
    if (online.link === "open" && online.pending !== "rejoin") this.online.send({ type: "say", text });
    return true;
  }

  /** A message from the server: ours has arrived, or a friend wrote. */
  private heard(line: ChatLine) {
    const online = this.snap.online;
    if (!online) return;
    const mine = line.seat === this.me;
    this.patchOnline({
      chat: [...online.chat, line].slice(-CHAT_SHOWN),
      waiting: mine ? online.waiting.slice(1) : online.waiting,
      unread: mine || this.reading ? online.unread : online.unread + 1,
    });
    if (mine) return;
    if (this.snap.screen === "game" && !this.reading) {
      const letters = [...line.text];
      const text = letters.length > BUBBLE_TEXT ? `${letters.slice(0, BUBBLE_TEXT - 1).join("").trimEnd()}…` : line.text;
      this.bubble(line.seat, text, 2200 + text.length * 60);
    } else play("click", { rate: 0.85 + line.seat * 0.14, volume: 0.35 });
  }

  /** Back in our seat: what was written meanwhile, and our own messages that never left. */
  private catchUp(lines: ChatLine[]) {
    const online = this.snap.online;
    if (!online) return;
    const last = online.chat.at(-1)?.at;
    const missed = last === undefined ? [] : lines.filter((l) => l.at > last);
    const waiting = [...online.waiting];
    for (const l of missed) if (l.seat === this.me && l.text === waiting[0]) waiting.shift();
    const unread = this.reading ? 0 : online.unread + missed.filter((l) => l.seat !== this.me).length;
    this.patchOnline({ chat: lines, waiting, unread });
    for (const text of waiting) this.online?.send({ type: "say", text });
  }

  private online: OnlineClient | null = null;
  /** Steps from the server not animated yet, and the loop waiting for one. */
  private inbox: ServerMsg[] = [];
  private wake: (() => void) | null = null;
  /** Our own action is on its way to the server. */
  private awaitingMine = false;
  private replies = new Map<"hint" | "history", (msg: ServerMsg) => void>();
  /** Ends the pause before the guided game starts. */
  private guideResume: (() => void) | null = null;
  private guideTries = 0;
  /** A guided deal's points so far, by seat: shown on the plates as they fall. */
  private trialPoints = [0, 0, 0, 0];
  /** Ends the pause while a new game is introduced. */
  private introResolve: (() => void) | null = null;
  /** Times a taken round was explained in this deal. */
  private explained = 0;
  private unlockQueue: string[] = [];
  private unlockId = 0;

  constructor(private table: Table) {
    table.setHandlers({
      onCardTap: (card, playable) => (this.snap.screen === "lesson" ? this.tutor.tap(card) : this.tapCard(card, playable)),
      onLastTrickTap: () => this.viewLastTrick(),
      onModel: (m) => {
        this.syncLine(m);
        music.place(m.contract, progressOf(m));
      },
      canAskFace: () => (this.snap.screen === "game" || this.snap.screen === "lesson") && !this.snap.guide,
      onOwnPlateTap: () => this.tapOwnPlate(),
    });
    this.tutor = new Tutor({
      table,
      names: () => this.snap.names.length ? this.snap.names : this.namesFor(),
      faces: () => this.faces,
      show: (lesson) => this.set({ lesson, passing: lesson?.passing ?? null }),
      notice: (text, duration) => this.notice(text, duration),
      banner: (title, sub) => this.showBanner(title, sub),
      pace: () => SPEED[this.snap.settings.speed].table,
      completed: (id) => {
        this.owl.learned(id);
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

  /** Puts new faces on the plates of a game in play. */
  private showFaces() {
    if (!this.model || this.snap.screen !== "game") return;
    const faces = this.faces;
    if (faces.every((f, i) => f === this.model!.faces[i])) return;
    this.model = { ...this.model, faces };
    void this.table.render(this.model);
  }

  // --- stats and achievements ---

  openStats() {
    play("click");
    this.leaveTable();
    this.set({ screen: "stats", stats: { ...this.keeper.stats } });
  }

  resetStats() {
    this.keeper.reset();
    this.set({ stats: { ...this.keeper.stats }, past: forget() });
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
    this.set({ screen: "learn", after: null, hasSave: !!localStorage.getItem(SAVE_KEY) });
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

  /** The owl's offer: a lesson now, then straight back to the table. */
  async practise(id: string) {
    const { state, matchEnd } = this.snap;
    const index = LESSONS.findIndex((l) => l.id === id);
    if (state && !matchEnd && !this.online) {
      // The engine may be a step ahead of the last save: keep where it stands.
      localStorage.setItem(SAVE_KEY, JSON.stringify(await this.engine.save()));
    }
    // A match waiting on the menu is never replaced by a new one.
    const after: Snapshot["after"] = localStorage.getItem(SAVE_KEY) ? "match" : "play";
    this.startLesson(index);
    this.introResolve?.();
    this.introResolve = null;
    this.set({ after, intro: null, line: null, notice: null });
  }

  /** From a lesson back to the match it interrupted, or to a new one. */
  async backToPlay() {
    play("click");
    const { after } = this.snap;
    this.leaveTable();
    this.set({ after: null });
    await (after === "match" ? this.resume() : this.newMatch(true));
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
    this.updateSettings({ met: true, difficulty: "easy" });
    this.leaveTable();
    void this.newMatch(true);
  }

  private leaveTable() {
    this.tutor.stop();
    delete document.documentElement.dataset.lesson;
    music.place(null, 0);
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
        // Off the table, the last game must not come back behind the menu.
        if (this.model && this.snap.screen === "game") {
          this.model = { ...this.model, names };
          void this.table.render(this.model);
        }
      });
      return;
    }
    this.set({ settings });
    if (patch.face !== undefined) {
      // Friends see the new face too: the room tells everybody.
      if (this.online && this.snap.online?.room) this.online.send({ type: "face", face: settings.face });
      else this.showFaces();
    }
    if (patch.help && this.model && this.snap.screen === "game") {
      this.model = { ...this.model, help: patch.help === "off" ? undefined : patch.help };
      void this.table.render(this.model);
    }
  }

  private applySettings(s: Settings) {
    setLang(s.lang);
    setVolume(s.volume, s.muted);
    music.setVolume(s.music);
    this.table.speed = SPEED[s.speed].table;
    this.table.setPixelLevel(s.pixel);
    document.documentElement.dataset.pixel = String(s.pixel);
  }

  /** The level is how well they play; whom each goes after first is in their character. */
  private botsFor(d: Difficulty): string[] {
    const bot = d === "easy" ? "heuristic" : d === "hard" ? "ismcts:2000" : this.engine.model ? "nn" : "ismcts:200";
    return ["human", ...TEMPERS.map((temper) => `${temper}:${bot}`)];
  }

  /** Who sits where, by seat: the rivals, and null for people. */
  get rivals(): (Rival | null)[] {
    return rivalsAt(this.online ? this.snap.online?.room ?? null : null);
  }

  /** Whose face shows at each seat: the rivals', and people's own. */
  get faces(): (Who | null)[] {
    const room = this.online ? this.snap.online?.room ?? null : null;
    const own = (code: string | null | undefined) => (code && decode(code) ? code : null);
    return this.rivals.map((rival, seat) => rival ?? own(room ? room.seats[seat].face : this.snap.settings.face));
  }

  private namesFor(): string[] {
    return [playerName(this.snap.settings.name), ...botNames()];
  }

  // --- match lifecycle ---

  /** Nobody has played here yet: the menu shows the welcome instead. */
  get newcomer(): boolean {
    const { settings, hasSave, stats, lessonsDone } = this.snap;
    return !settings.met && !hasSave && !lessonsDone.length && !stats.deals && !stats.matches;
  }

  async newMatch(quick: boolean) {
    this.leaveOnline();
    this.set({ me: 0, guide: null, after: null });
    const bots = this.botsFor(this.snap.settings.difficulty);
    const seed = (Math.random() * 2 ** 32) >>> 0;
    const { stats } = this.snap;
    const firstEver = !stats.matches && !stats.quick.played;
    this.keeper.startMatch(this.snap.settings.difficulty, quick);
    this.fadeHelp();
    if (quick) {
      // No draw: straight to the cards. In a first match, a bot is master
      // first, so the player sees how it goes before choosing a game.
      const master = firstEver ? 1 + (seed % 3) : seed % 4;
      // That first game is an easy one to grasp, too.
      const opening = firstEver ? FIRST_GAMES[seed % FIRST_GAMES.length] : undefined;
      const state = await this.engine.newMatch(seed, this.me, bots, master, true, opening);
      await this.begin(state, undefined, opening);
      return;
    }
    // Everyone draws a card; the highest becomes the first master.
    const draw = await this.engine.draw(seed);
    const state = await this.engine.newMatch(seed, this.me, bots, draw.master);
    await this.begin(state, draw);
  }

  // --- the first visit ---

  /** Where the introduction goes on after Make it yours, on the first visit. */
  private resumeAt = 0;

  /**
   * Make it yours (ui/setup.tsx). Whoever knows the game sees it at once, from
   * the first screen. A newcomer sees it once they have played a little: after
   * part I of the introduction, which then goes on at `page`.
   */
  openSetup(setupFor: Snapshot["setupFor"], page = 0) {
    play("click");
    // Whoever knows the game starts without card help, and can ask for it there.
    this.updateSettings({ help: setupFor === "menu" ? "off" : "full" });
    this.resumeAt = page;
    this.set({ screen: "setup", setupFor, setupSeen: setupFor === "cards" || this.snap.setupSeen });
  }

  /** Back to where it was opened from: the first screen, or the end of part I. */
  setupBack() {
    play("click");
    if (this.snap.setupFor === "cards") return this.set({ screen: "warmup", introAt: { page: this.resumeAt - 1, again: false } });
    this.set({ screen: "menu" });
  }

  setupDone() {
    play("click");
    if (this.snap.setupFor === "cards") return this.set({ screen: "warmup", introAt: { page: this.resumeAt, again: false } });
    this.updateSettings({ met: true });
    this.set({ screen: "menu" });
  }

  // --- the guided first game ---

  /** The first minute: a few card duels, before the first real hand. */
  startWarmup() {
    play("click");
    this.leaveOnline();
    // Whoever asks for the introduction wants the help that goes with it.
    this.updateSettings({ help: "full", seen: [], faded: false });
    this.set({ screen: "warmup", introAt: null, setupSeen: false });
  }

  /**
   * One full deal of the introduction's n-th game, against the gentlest bots,
   * with a rival as master. `again`: the introduction was opened again later.
   */
  async startTrial(n: number, again = false) {
    play("click");
    this.leaveOnline();
    const contract = JOURNEY[n];
    // In Kill the King, deals where the player holds the King and gets a chance to pass it on.
    const random = (Math.random() * 2 ** 32) >>> 0;
    const { seed, master } = contract === "kill_the_king" ? GUIDE_DEALS[this.guideTries++ % GUIDE_DEALS.length] : { seed: random, master: 1 + (random % 3) };
    const bot = "heuristic";
    // Only one deal is played. Short matches leave out Jack's Ladder, so it opens a full one.
    const quick = contract !== "jacks_ladder";
    const state = await this.engine.newMatch(seed, 0, ["human", bot, bot, bot], master as Seat, quick, contract);
    document.documentElement.dataset.lesson = "";
    this.table.refit();
    this.trialPoints = [0, 0, 0, 0];
    const took: Took[] = [0, 1, 2, 3].map(() => ({ tricks: 0, cards: [], place: null }));
    const tip = contract === "kill_the_king" ? t("guide.intro") : trialWords().intro;
    this.set({ me: 0, after: null, introAt: null, guide: { contract, game: n, again, stage: "intro", tip, now: false, points: null, took, master: state.view.master } });
    await this.begin(state, undefined, contract);
  }

  /** The introduction is over: a first quick match, against the gentlest bots. */
  afterWarmup() {
    this.updateSettings(this.snap.settings.met ? {} : { met: true, difficulty: "easy" });
    void this.newMatch(true);
  }

  /** From a guided deal's score: the next game's page, or after the last one, a first match. */
  trialNext() {
    const g = this.snap.guide;
    if (!g) return;
    const next = g.game + 1;
    if (next >= JOURNEY.length && !g.again) return this.playAfterGuide();
    play("click");
    this.toMenu();
    if (next < JOURNEY.length) this.set({ screen: "warmup", introAt: { game: next, again: g.again } });
  }

  trialAgain() {
    const g = this.snap.guide;
    if (g) void this.startTrial(g.game, g.again);
  }

  /** Leaves a guided deal for its game's page in the introduction. */
  trialLeave() {
    const g = this.snap.guide;
    if (!g) return;
    play("click");
    this.toMenu();
    this.set({ screen: "warmup", introAt: { game: g.game, again: g.again } });
  }

  // --- the owl ---

  /** Reads the deal that just ended. With help on, also advises, when there is something to say. */
  private async advise(view: PlayerView): Promise<Advice | null> {
    this.rewindPoint = null;
    if (this.online || this.snap.guide) return null;
    const deal = (await this.engine.history()).at(-1);
    if (!deal) return null;
    const owl = this.owl.state;
    const review = reviewDeal(deal, this.me);
    for (const [id, n] of Object.entries(review.needs)) this.owl.need(id, n);
    this.owl.prove(review.proven);
    if (this.help === "off") return null;
    const { moment } = review;
    const lesson = view.phase === "finished" ? null : this.lessonNow(view);
    if (!moment && !lesson?.needed) return null;
    const saved = await this.engine.save();
    const rewind = !!moment && owl.rewound !== saved.seed;
    if (moment && rewind) this.rewindPoint = { saved, deal, moment, owl };
    return { moment, rewind, lesson };
  }

  /** The lesson that fits this point of the match. */
  private lessonNow(view: PlayerView): Advice["lesson"] {
    const done = this.snap.lessonsDone;
    const quick = view.total_deals < 32;
    // About to choose a game for the first time: that is the lesson to have.
    if (view.phase === "choosing_contract" && view.master === this.me && !done.includes("master")) return { id: "master", needed: true };
    return pickLesson(this.owl.state, done, (id) => !(quick && (id === "jacks" || id === "aces")));
  }

  /** Once a match: back to the round that hurt, with everything else as it was. */
  async turnBack() {
    const point = this.rewindPoint;
    if (!point) return;
    const { saved, deal, moment } = point;
    this.rewindPoint = null;
    play("shuffle");
    this.runToken++;
    this.continueResolve?.();
    this.continueResolve = null;
    this.owl.state = { ...point.owl, rewound: saved.seed };
    this.owl.save();
    this.keeper.rollback();
    this.keeper.contract(deal.contract, deal.master, deal.initial_hands[this.me]);
    deal.tricks.slice(0, moment.round).forEach((x) => this.keeper.trick(x));
    this.keeper.hint(); // a match with help in it
    const back = { ...saved, log: saved.log.slice(0, saved.log.length - deal.moves.length + moment.move) };
    localStorage.setItem(SAVE_KEY, JSON.stringify(back));
    const state = await this.engine.restore(back);
    this.set({ stats: { ...this.keeper.stats } });
    await this.begin(state, undefined, undefined, t("rewind.back", moment.round + 1, cardLabel(moment.alt)));
  }

  /** The owl's word on the menu and after a match: a lesson worth taking, if there is one. */
  get owlOffer(): Advice["lesson"] {
    return pickLesson(this.owl.state, this.snap.lessonsDone);
  }

  /** The player has read what the King does: start. */
  guideGo() {
    if (this.snap.guide?.stage !== "intro") return;
    play("click");
    this.patchGuide({ stage: "play", tip: this.snap.guide.contract === "jacks_ladder" ? trialWords().ladder : t("guide.watch") });
    this.guideResume?.();
    this.guideResume = null;
  }

  /** From the last guided deal to a first real match. */
  playAfterGuide() {
    play("click");
    this.runToken++;
    this.leaveTable();
    this.afterWarmup();
  }

  private patchGuide(patch: Partial<GuideView>) {
    if (this.snap.guide) this.set({ guide: { ...this.snap.guide, ...patch } });
  }

  /** In a guided deal: the trick goes on its taker's account, and its cost on their plate. */
  private tallyTrick(trick: { winner: Seat; points: number; cards: Card[] }, m: TableModel) {
    const g = this.snap.guide!;
    const took = g.took.map((x, seat) => (seat === trick.winner ? { ...x, tricks: x.tricks + 1, cards: [...x.cards, ...trick.cards.filter((c) => cardCost(g.contract, c) > 0)] } : x));
    this.trialPoints[trick.winner] += trick.points;
    m.totals = [...this.trialPoints];
    this.patchGuide({ took });
  }

  /** Says what the trick cost, and why, long enough to be read. */
  private async sayTrick(trick: { winner: Seat; points: number; cards: Card[] }) {
    const g = this.snap.guide!;
    const w = trialWords();
    const you = trick.winner === this.me;
    if (!trick.points) {
      if (g.contract !== "kill_the_king") return;
      this.patchGuide({ tip: tr("guide.took", this.who(trick.winner), you), now: false });
      await sleep(2000);
      return;
    }
    const doubled = trick.winner === g.master;
    const costly = trick.cards.filter((c) => cardCost(g.contract, c) > 0);
    // What the trick itself costs, past its cards: 5 for taking it, 40 for being the last.
    const rest = trick.points / (doubled ? 2 : 1) - costly.reduce((sum, c) => sum + cardCost(g.contract, c), 0);
    const what = [...(rest === 5 || rest === 45 ? [w.trick] : []), ...(rest >= 40 ? [w.last] : []), ...costly.map(cardLabel)].join(" + ");
    const pts = `+${trick.points}${doubled ? ` ${w.double}` : ""}`;
    this.table.floatText(trick.winner, `+${trick.points}`, "#ff93a4", 44);
    this.patchGuide({ tip: fill(you ? w.tookYou : w.took, { who: this.who(trick.winner), what, pts }), now: false });
    await sleep(2400);
  }

  /** In Jack's Ladder: the first two out get points off, shown on their plates. */
  private tallyOut(seat: Seat, place: number, points: number, m: TableModel) {
    const g = this.snap.guide!;
    const w = trialWords();
    this.trialPoints[seat] += points;
    m.totals = [...this.trialPoints];
    const took = g.took.map((x, s) => (s === seat ? { ...x, place } : x));
    const pts = `${points < 0 ? "−" + -points : "+" + points}${seat === g.master ? ` ${w.double}` : ""}`;
    this.patchGuide({ took, tip: fill(seat === this.me ? w.outYou : w.out, { who: this.who(seat), pts }), now: false });
  }

  /** The table's model of a view. A guided deal shows its points as they fall. */
  private modelOf(view: PlayerView): TableModel {
    const m = modelFromView(view, this.snap.names, this.faces);
    if (this.snap.guide) m.totals = [...this.trialPoints];
    const help = this.help;
    if (help !== "off") m.help = help;
    return m;
  }

  /** Card help in force: a guided deal always shows all of it. */
  private get help(): Help {
    return this.snap.guide ? "full" : this.snap.settings.help;
  }

  private syncLine(m: TableModel) {
    const line = this.snap.screen === "game" ? lineOf(m) : null;
    if (JSON.stringify(line) !== JSON.stringify(this.snap.line)) this.set({ line });
  }

  /** Explains a game the first time a player on full help meets it. */
  private async introduce(contract: Contract, master: Seat) {
    const { seen } = this.snap.settings;
    if (this.help !== "full" || this.online || this.snap.guide || seen.includes(contract)) return false;
    await new Promise<void>((resolve) => {
      this.introResolve = resolve;
      this.set({ intro: { contract, master }, banner: null });
    });
    this.set({ intro: null });
    this.updateSettings({ seen: [...this.snap.settings.seen, contract] });
    return true;
  }

  closeIntro() {
    play("click");
    this.introResolve?.();
    this.introResolve = null;
  }

  /** Which game suits the hand, for a new player facing seven choices. */
  private async suggest(token: number) {
    if (this.help !== "full" || this.online) return;
    const action = await this.engine.hint();
    if (token !== this.runToken || !this.snap.choosing || action.type !== "choose_contract") return;
    const view = this.snap.state!.view;
    const hard = action.value === "la_grande" || action.value === "jacks_ladder";
    this.set({ suggested: hard ? gentleGame(view.hand, view.remaining) : action.value });
  }

  /** On full help: why these cards are now yours. Says so twice a deal at most. */
  private explainTaken(cards: { seat: Seat; card: Card }[], contract: Contract | null): boolean {
    if (this.help !== "full" || this.snap.guide || contract === "la_grande" || this.explained >= 2) return false;
    const best = strongest(cards);
    const costly = cards.filter((x) => cardCost(contract, x.card)).map((x) => cardLabel(x.card));
    if (best?.seat !== this.me || !costly.length) return false;
    this.explained++;
    this.notice(t("help.taken", cardLabel(best.card), SUIT_SYMBOL[suitOf(best.card)], costly.join(" ")), 5000);
    return true;
  }

  async resume() {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return;
    this.leaveOnline();
    this.set({ me: 0, guide: null, after: null });
    try {
      const saved = JSON.parse(raw) as SavedGame;
      // Older saves name the bots without their temper, or all with "target:".
      const plain = saved.bots.map((b) => b.replace(/^(target|hunter|grudge|trickster):/, "")).map((b) => (b === "nn" && !this.engine.model ? "ismcts:200" : b));
      saved.bots = plain.map((b, seat) => (seat && /^(heuristic|nn|ismcts)/.test(b) ? `${TEMPERS[seat - 1]}:${b}` : b));
      const state = await this.engine.restore(saved);
      const bot = plain[1] ?? "";
      this.keeper.resumeMatch(bot === "heuristic" ? "easy" : bot.startsWith("ismcts:2000") ? "hard" : "medium", !!saved.quick);
      await this.begin(state);
    } catch (e) {
      localStorage.removeItem(SAVE_KEY);
      this.set({ hasSave: false });
      this.toast(t("toast.resume", e instanceof Error ? e.message : String(e)));
    }
  }

  /** `opening`: the first game, when it was set rather than chosen. */
  private async begin(state: EngineState, draw?: Draw, opening?: Contract, note?: string) {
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
    this.model = this.modelOf(state.view);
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
    if (opening) {
      const { master, hand } = state.view;
      this.record?.contract(opening, master, hand);
      play("choose");
      if (!(await this.introduce(opening, master))) {
        this.showBanner(gameName(opening), t("banner.chooses", this.who(master), master === this.me, gameDesc(opening)), opening);
        await sleep(this.speed.banner);
      }
      if (token !== this.runToken) return;
      // A guided deal is one deal, not a match: its coach says what matters.
      if (!this.snap.guide) this.notice(t("quick.intro"), 8000);
    }
    if (note) this.notice(note, 7000);
    else if (!state.view.deals_played && !state.view.moves.length) this.characters.greet(this.online ? null : this.snap.past);
    await (this.online ? this.runOnline(token) : this.run(token));
  }

  toMenu() {
    this.leaveOnline();
    this.characters.stopWaiting();
    this.runToken++;
    this.continueResolve?.();
    this.continueResolve = null;
    this.guideResume?.();
    this.guideResume = null;
    this.introResolve?.();
    this.introResolve = null;
    this.leaveTable();
    this.held = null;
    this.set({ screen: "menu", guide: null, introAt: null, after: null, line: null, intro: null, suggested: null, notice: null, speech: null, reacting: null, reactions: [], state: null, dealResult: null, matchEnd: null, choosing: false, passing: null, drawing: false, viewingTrick: null, busy: false, hasSave: !!localStorage.getItem(SAVE_KEY) });
  }

  /** Plays bot turns until it is the human's turn or the match ends. */
  private async run(token: number) {
    if (this.snap.guide?.stage === "intro") {
      if (this.snap.guide.contract === "kill_the_king") this.table.pulse("KH");
      await new Promise<void>((resolve) => (this.guideResume = resolve));
      if (token !== this.runToken) return;
    }
    while (token === this.runToken) {
      const state = this.snap.state!;
      if (state.finished || this.guideOver) {
        this.set({ busy: false });
        return;
      }
      if (state.current_player === this.me) {
        const view = state.view;
        const choosing = view.phase === "choosing_contract";
        const passing = choosing ? null : passingFor(view);
        this.model = this.modelOf(view);
        await this.table.render(this.model);
        this.set({ busy: false, choosing, passing, suggested: null });
        play("turn");
        if (choosing) void this.suggest(token);
        else this.characters.waitFor(this.help === "full");
        if (this.snap.guide) {
          const { text, card } = guideTip(view, this.snap.guide.contract);
          this.patchGuide({ tip: text, now: !!card });
          if (card) this.table.pulse(card);
        }
        return;
      }
      await sleep(this.speed.bot * thinking(this.rivals[state.current_player!]));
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
      // The guided game is one deal: what follows it stays off the table.
      if (this.guideOver) return;
    }
    if (token !== this.runToken) return;
    this.set({ state: step.state });
    this.model = this.modelOf(step.state.view);
    this.save();
  }

  private get guideOver(): boolean {
    return this.snap.guide?.stage === "over";
  }

  private async save() {
    if (this.online || this.snap.guide) return;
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
    switch (ev.event) {
      case "hands_dealt": {
        this.model = this.modelOf(finalState.view);
        play("shuffle");
        await sleep(300);
        this.dealSounds();
        await this.table.render(this.model, { deal: true });
        if (this.crowned) this.characters.crowned();
        this.crowned = false;
        return;
      }
      case "contract_chosen": {
        this.collected.clear();
        this.announced.clear();
        this.explained = 0;
        m.contract = ev.contract;
        m.phase = "playing";
        this.record?.contract(ev.contract, ev.master, m.hand);
        this.model = m;
        play("choose");
        if (this.help === "full" && !this.online && !this.snap.settings.seen.includes(ev.contract)) {
          await this.table.render(m);
          const run = this.runToken;
          await this.introduce(ev.contract, ev.master);
          if (run !== this.runToken) return;
        } else {
          this.showBanner(gameName(ev.contract), t("banner.chooses", this.who(ev.master), ev.master === this.me, gameDesc(ev.contract)), ev.contract);
          await this.table.render(m);
          await sleep(this.speed.banner);
        }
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
        // A full trick: nobody is to play until it is collected, and its winner leads.
        m.toPlay = again ? ev.seat : m.trick.length === 4 ? null : (ev.seat + 1) % 4;
        if (again) this.table.floatText(ev.seat, t("float.again"), "#ffc23d", 28);
        this.model = m;
        // Each card of a trick lands a little higher in pitch.
        play("play", { rate: 1 + 0.07 * (m.contract === "jacks_ladder" ? 0 : m.trick.length - 1) });
        await this.table.render(m);
        return;
      }
      case "passed": {
        play("pass");
        this.characters.stuck(ev.seat);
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
        if (this.snap.guide) this.tallyOut(ev.seat, ev.place, ev.points, m);
        await this.table.render(m);
        this.characters.out(ev.seat, ev.place === 0);
        await sleep(this.speed.trick);
        return;
      }
      case "trick_completed": {
        // The card that takes it lights up. New players need a moment longer to see it.
        this.table.showWinner(ev.trick.winner);
        await sleep(this.speed.trick * (this.help === "full" ? 1.6 : 1));
        const t = ev.trick;
        const explained = this.explainTaken(m.trick, m.contract);
        m.trick = [];
        // Only the last trick stays visible; the points stay secret until the deal ends.
        m.lastTrick = { leader: t.leader, winner: t.winner, cards: [...t.cards] };
        m.tricksWon[t.winner] += 1;
        this.record?.trick(t);
        m.toPlay = t.winner;
        this.model = m;
        play(t.points >= 60 ? "penalty_big" : t.points > 0 ? "penalty" : "collect");
        this.table.impact(t.points);
        this.characters.trick(t, m.contract);
        for (const c of t.cards) this.collected.add(c);
        const gone = exhaustedSets(m.contract, this.collected, this.announced);
        if (gone.length && !explained && !this.snap.guide) this.notice(gone.join(" · "));
        if (this.snap.guide) this.tallyTrick(t, m);
        await this.table.render(m);
        if (this.snap.guide) await this.sayTrick(t);
        return;
      }
      case "took_everything": {
        this.sweptBy = ev.seat;
        this.characters.sweep(ev.seat);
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
        if (this.snap.guide) {
          // A first real match starts against the gentlest bots.
          this.updateSettings(this.snap.settings.met ? {} : { met: true, difficulty: "easy" });
          this.trialPoints = [...ev.points];
          m.totals = [...ev.points];
          m.toPlay = null;
          this.model = m;
          await this.table.render(m);
          const best = Math.min(...ev.points) === ev.points[this.me];
          if (best) this.table.celebrate(this.me);
          play(best ? "win" : "lose");
          await sleep(1100);
          // What went well here needs no lesson later.
          const deal = (await this.engine.history()).at(-1);
          if (deal) this.owl.prove(reviewDeal(deal, this.me).proven);
          this.patchGuide({ stage: "over", points: [...ev.points] });
          return;
        }
        const run = this.runToken;
        const resets = ev.resets.map((seat) => ({ seat, from: m.totals[seat] + ev.points[seat] }));
        m.totals = [...ev.totals];
        const leads = (marks: TableModel["marks"]) => ["crown", "blaze"].includes(marks[this.me] ?? "");
        const led = leads(m.marks);
        m.marks = marksOf(finalState.view);
        this.crowned = !led && leads(m.marks);
        m.toPlay = null;
        this.model = m;
        await this.table.render(m);
        await sleep(400);
        const view = finalState.view;
        const word = this.characters.afterDeal(ev.points, ev.resets, this.sweptBy);
        const result: DealResult = {
          contract: ev.contract,
          master: m.master,
          points: ev.points,
          totals: ev.totals,
          dealNumber: view.deals_played,
          totalDeals: view.total_deals,
          sweptBy: this.sweptBy,
          resets,
          marks: m.marks,
          advice: await this.advise(finalState.view),
          word: this.snap.settings.talk ? word : null,
        };
        // The deal is about to be counted: leaving now must not play its end again.
        const saved = this.record && !finalState.finished ? await this.engine.save() : null;
        if (run !== this.runToken) return;
        if (saved) localStorage.setItem(SAVE_KEY, JSON.stringify(saved));
        this.announce(this.record?.dealEnded(ev.contract, ev.points, ev.totals, view.deals_played, m.master, this.sweptBy) ?? []);
        this.sweptBy = null;
        const humanPts = ev.points[this.me];
        play(ev.resets.includes(this.me) || humanPts < 0 || (humanPts === 0 && ev.contract !== "jacks_ladder") ? "chime" : humanPts > 0 ? "penalty" : "collect");
        await new Promise<void>((resolve) => {
          this.continueResolve = resolve;
          this.set({ dealResult: result });
        });
        if (run !== this.runToken) return;
        this.set({ dealResult: null });
        // Say what the signs mean when they first appear.
        if (view.deals_played === MARKS_FROM_DEAL) this.notice(t("notice.marks"), 7000);
        return;
      }
      case "master_changed": {
        m.master = ev.master;
        this.model = m;
        this.showBanner(t("banner.master", this.who(ev.master), ev.master === this.me), finalState.view.total_deals < 32 ? t("quick.masterSub") : t("banner.masterSub"));
        this.characters.master(ev.master);
        await sleep(this.speed.banner);
        return;
      }
      case "match_ended": {
        // Matches with friends are not counted in the record (yet).
        const { unlocked, report } = this.record?.matchEnded(ev.totals, ev.winners) ?? { unlocked: [], report: null };
        if (this.record) this.set({ past: remember(ev.totals, this.me, this.rivals) });
        const word = this.snap.settings.talk ? this.characters.afterMatch(ev.totals, ev.winners) : null;
        this.set({ matchEnd: { totals: ev.totals, winners: ev.winners, word }, matchReport: report });
        this.announce(unlocked);
        localStorage.removeItem(SAVE_KEY);
        // The final screen plays the win or lose sound when it crowns the king.
        return;
      }
    }
  }

  /** After a few matches the arrows step back; the line of strength stays. */
  private fadeHelp() {
    const { stats, settings } = this.snap;
    if (settings.help !== "full" || settings.faded || stats.matches + stats.quick.played < HELP_MATCHES) return;
    // Once only: whoever brings the arrows back keeps them.
    this.updateSettings({ help: "light", faded: true });
    this.notice(t("help.fade"), 10000);
  }

  private who(seat: Seat): string {
    return seat === this.me ? t("you") : this.snap.names[seat];
  }

  private showBanner(title: string, sub?: string, game?: Contract) {
    const id = ++this.bannerId;
    this.set({ banner: { id, title, sub, game } });
    setTimeout(() => {
      if (this.snap.banner?.id === id) this.set({ banner: null });
    }, this.speed.banner + 600);
  }

  notice(text: string, duration = 3200) {
    const id = ++this.toastId;
    play("chime");
    // One thing to read at a time: a tip silences whoever was talking.
    this.set({ notice: { id, text, duration }, speech: null });
    setTimeout(() => {
      if (this.snap.notice?.id !== id) return;
      this.set({ notice: null });
      const held = this.held;
      this.held = null;
      if (held && this.canTalk()) this.say(held, true);
    }, duration);
  }

  /** A greeting that waits for the tip on screen to go. */
  private held: Remark | null = null;

  /**
   * A rival speaks: a bubble by their plate, in a voice of their own. Never
   * over a tip: a greeting waits for it, a passing reaction is dropped.
   */
  private say(remark: Remark, sure = false) {
    if (this.snap.notice) {
      if (sure) this.held = remark;
      return;
    }
    const id = ++this.speechId;
    const duration = 1700 + remark.text.length * 48;
    const rate = [1.15, 0.62, 1.7][remark.who];
    for (let i = 0; i < 3; i++) setTimeout(() => this.snap.speech?.id === id && play("click", { rate: rate * (0.94 + Math.random() * 0.14), volume: 0.45 }), i * 85);
    this.set({ speech: { ...remark, id, duration, spot: this.table.speechSpot(remark.seat) } });
    setTimeout(() => {
      if (this.snap.speech?.id === id) this.set({ speech: null });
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
    this.characters.stopWaiting();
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
      // Stuck on the rule of suits: the owl remembers.
      if (this.record && state.view.contract !== "jacks_ladder") this.owl.need("follow", 1);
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
    const quick = (this.snap.state?.view.total_deals ?? 32) < 32;
    if (!this.online) return void this.newMatch(quick);
    if (this.snap.online?.room?.host === this.me) this.online.send({ type: "start", quick });
  }

  // --- online play ---

  /** Opens the friends screen. A code from an invite link is filled in. */
  openOnline(code = "") {
    this.runToken++;
    this.leaveTable();
    this.set({
      screen: "online",
      after: null,
      online: { link: "connecting", room: null, receivedAt: 0, code, pending: loadSession() ? "rejoin" : null, chat: [], waiting: [], unread: 0, chatOpen: false },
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
    this.online.send({ type: "create", name, face: this.snap.settings.face });
  }

  joinRoom(code: string) {
    const name = this.onlineName();
    const room = code.replace(/[\s-]/g, "").toUpperCase();
    if (!name || !this.online || !room) return;
    play("click");
    this.patchOnline({ pending: "join", code: room });
    this.online.send({ type: "join", room, name, face: this.snap.settings.face });
  }

  startOnline(quick: boolean) {
    play("click");
    this.online?.send({ type: "start", quick });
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
        if (this.snap.screen === "game") {
          this.set({ names: this.onlineNames(room) });
          this.showFaces();
        }
        return;
      }
      case "started": {
        this.inbox = [];
        this.awaitingMine = false;
        // A quick match skips the show of the draw.
        const quick = msg.state.view.total_deals < 32;
        void this.begin(msg.state, quick ? undefined : msg.draw);
        // A friend who came by invite may be playing for the first time.
        if (quick && !this.snap.stats.matches && !this.snap.stats.quick.played) this.notice(t("quick.intro"), 9000);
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
          this.patchOnline({ room: null, pending: null, code: "", chat: [], waiting: [], unread: 0, chatOpen: false });
        } else this.patchOnline({ pending: null });
        // A message the server refused is not waiting any more.
        if (msg.code === "too_fast" || (msg.code === "busy" && !this.awaitingMine)) this.patchOnline({ waiting: this.snap.online?.waiting.slice(1) ?? [] });
        if (this.awaitingMine) {
          this.awaitingMine = false;
          this.nudge();
        }
        this.toast(text);
        return;
      }
      case "react":
        this.showReaction(msg.seat, msg.react);
        return;
      case "say": {
        const { type: _, ...line } = msg;
        this.heard(line);
        return;
      }
      case "chat":
        this.catchUp(msg.lines);
        return;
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
    return { totals, winners: [0, 1, 2, 3].filter((s) => totals[s] === best), word: null };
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
          await sleep(this.speed.bot * thinking(this.rivals[next.seat]));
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
        this.model = this.modelOf(view);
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
    this.model = this.modelOf(state.view);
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
