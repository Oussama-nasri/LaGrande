// The three rivals as characters: who sits where, how they feel about what
// just happened, when they speak, and what they remember of past matches.
// They only ever react to what everybody at the table saw.
import type { Contract, RoomInfo, Seat, TrickRecord } from "../engine/protocol";
import type { Mood, Rival } from "../ui/faces";
import { lang } from "../i18n";
import { voiceIn, type Line } from "../i18n/talk";
import { cardCost } from "./aids";

/** The bots' tempers in seat order, as the engine names them (crates/core/src/target.rs). */
export const TEMPERS = ["hunter", "grudge", "trickster"] as const;

/** How long each thinks before a card, next to the usual pause. */
export const thinking = (who: Rival | null): number =>
  who === 0 ? 1.05 : who === 1 ? 0.7 : who === 2 ? 0.75 + Math.random() * 0.8 : 1;

/** The rival at each seat, null where a person plays. Bots take the seats in table order. */
export function rivalsAt(room: RoomInfo | null): (Rival | null)[] {
  if (!room) return [null, 0, 1, 2];
  let k = 0;
  return room.seats.map((s) => (s.kind === "human" ? null : ((k++ % 3) as Rival)));
}

// ---------- what they remember ----------

const KEY = "lagrande.rivals.v1";

export interface Past {
  /** Matches the player finished ahead of this rival, and behind. */
  ahead: number;
  behind: number;
  last: "ahead" | "behind" | null;
}

export function loadPast(): Past[] {
  const none = (): Past => ({ ahead: 0, behind: 0, last: null });
  try {
    const stored = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return [0, 1, 2].map((i) => ({ ...none(), ...stored[i] }));
  } catch {
    return [none(), none(), none()];
  }
}

/** Counts a finished match. Level totals change nothing. */
export function remember(totals: number[], me: Seat, rivals: (Rival | null)[]): Past[] {
  const past = loadPast();
  rivals.forEach((who, seat) => {
    if (who === null || totals[seat] === totals[me]) return;
    const last = totals[me] < totals[seat] ? "ahead" : "behind";
    past[who] = { ...past[who], [last]: past[who][last] + 1, last };
  });
  localStorage.setItem(KEY, JSON.stringify(past));
  return past;
}

/** The record was wiped: they meet the player for the first time again. */
export function forget(): Past[] {
  localStorage.removeItem(KEY);
  return loadPast();
}

// ---------- how they react ----------

/** One rival's words: which seat, and what. */
export interface Remark {
  seat: Seat;
  who: Rival;
  text: string;
}

interface Host {
  rivals(): (Rival | null)[];
  me(): Seat;
  feel(seat: Seat, mood: Mood, ms: number): void;
  /** `sure`: a line worth waiting for (a greeting), not a passing reaction. */
  say(remark: Remark, sure: boolean): void;
  /** Whether they may speak now. */
  free(): boolean;
}

/** Quiet time between two remarks, so a line stays an event. */
const GAP_MS = 11_000;
/** Points in one trick worth a word. */
const WORTH = 20;

const pick = <T>(list: T[]): T => list[Math.floor(Math.random() * list.length)];

/** People's own faces react as well, even if only the rivals talk. */
const EVERYONE: Seat[] = [0, 1, 2, 3];

export class Characters {
  private last = 0;
  /** The last variant used of each line, so a pair alternates. */
  private turn = new Map<string, number>();
  private idled = false;
  private idleTimer = 0;

  constructor(private host: Host) {}

  private get seats(): Seat[] {
    const { host } = this;
    return host.rivals().flatMap((who, seat) => (who === null ? [] : [seat]));
  }

  remark(seat: Seat, line: Line): Remark | null {
    const who = this.host.rivals()[seat];
    if (who === null || who === undefined) return null;
    const options = voiceIn(lang(), who).lines[line];
    const key = `${who}${line}`;
    const n = this.turn.get(key) ?? Math.floor(Math.random() * options.length);
    this.turn.set(key, n + 1);
    return { seat, who, text: options[n % options.length] };
  }

  /** `sure`: a big moment, worth breaking the quiet for. */
  private speak(seat: Seat, line: Line, sure = false) {
    const now = performance.now();
    if (!this.host.free() || (!sure && now - this.last < GAP_MS)) return;
    const remark = this.remark(seat, line);
    if (!remark) return;
    this.last = now;
    this.host.say(remark, sure);
  }

  /** A new match: one of them greets the player, remembering last time (not online: `null`). */
  greet(past: Past[] | null) {
    this.idled = false;
    const seat = pick(this.seats);
    if (seat === undefined) return;
    const last = past?.[this.host.rivals()[seat]!].last;
    this.host.feel(seat, last === "ahead" ? "mad" : last === "behind" ? "smug" : "happy", 3500);
    this.speak(seat, last === "ahead" ? "beaten" : last === "behind" ? "ahead" : "hello", true);
  }

  master(seat: Seat) {
    this.host.feel(seat, "happy", 2600);
    if (Math.random() < 0.6) this.speak(seat, "master");
  }

  /** Somebody took a trick: whoever paid, whoever gave, and what they say about it. */
  trick(t: TrickRecord, contract: Contract | null) {
    const { host } = this;
    if (t.points < WORTH) return;
    const taker = t.winner;
    const costs = t.cards.map((card, i) => ({ seat: (t.leader + i) % 4, cost: cardCost(contract, card) }));
    const giver = costs.filter((c) => c.seat !== taker && c.cost >= WORTH).sort((a, b) => b.cost - a.cost)[0]?.seat;
    host.feel(taker, t.points >= 60 ? "mad" : "hurt", 4000);
    if (giver !== undefined) host.feel(giver, "smug", 4000);
    // The player's own doing gets an answer more often than not.
    const me = host.me();
    if (giver === me) this.speak(taker, "byYou", t.points >= 60);
    else if (taker === me && giver !== undefined) this.speak(giver, "dump", t.points >= 60);
    else if (giver !== undefined && Math.random() < 0.5) this.speak(giver, "dump");
    else this.speak(taker, "hit");
  }

  /** No card fits in Jack's Ladder. */
  stuck(seat: Seat) {
    this.host.feel(seat, "hurt", 1800);
  }

  out(seat: Seat, first: boolean) {
    this.host.feel(seat, "happy", 5000);
    if (first) this.speak(seat, "out");
  }

  sweep(seat: Seat) {
    for (const s of EVERYONE) this.host.feel(s, s === seat ? "happy" : "hurt", 6000);
    this.speak(seat, "sweep", true);
  }

  /** The player has just taken the lead of the match: somebody minds. */
  crowned() {
    const seat = this.seats.find((s) => this.host.rivals()[s] === 0) ?? this.seats[0];
    if (seat === undefined) return;
    this.host.feel(seat, "mad", 4000);
    this.speak(seat, "crown", true);
  }

  /** The face each seat makes over a finished game. */
  static dealMood(points: number[], seat: Seat): Mood {
    const p = points[seat];
    if (p < 0) return "happy";
    // Nothing is a fine result, unless somebody went below it.
    if (p === 0) return Math.min(...points) < 0 ? "hurt" : "happy";
    if (p === Math.max(...points)) return p >= 60 ? "mad" : "hurt";
    return "calm";
  }

  /** One word on the finished game, from whoever has the most to say. */
  afterDeal(points: number[], resets: Seat[], sweptBy: Seat | null): Remark | null {
    const { seats } = this;
    for (const s of EVERYONE) this.host.feel(s, Characters.dealMood(points, s), 5000);
    if (!seats.length) return null;
    const reborn = seats.find((s) => resets.includes(s));
    if (reborn !== undefined) return this.remark(reborn, "reset");
    if (sweptBy !== null) return seats.includes(sweptBy) ? this.remark(sweptBy, "good") : null;
    const worst = Math.max(...points);
    if (worst <= 0) return null;
    const sore = seats.find((s) => points[s] === worst);
    if (sore !== undefined) return this.remark(sore, "bad");
    // The player did worst: the one who did best is pleased about it.
    const best = Math.min(...points);
    const clean = seats.filter((s) => points[s] === best);
    return clean.length && best <= 0 ? this.remark(pick(clean), "good") : null;
  }

  /** The last word of the match. */
  afterMatch(totals: number[], winners: Seat[]): Remark | null {
    const { seats } = this;
    const king = seats.find((s) => winners.includes(s));
    if (king !== undefined) return this.remark(king, "win");
    const runnerUp = [...seats].sort((a, b) => totals[a] - totals[b])[0];
    return runnerUp === undefined ? null : this.remark(runnerUp, "lose");
  }

  /** The player is taking their time. Said once per match, and never to a beginner. */
  waitFor(patient: boolean) {
    this.stopWaiting();
    if (patient || this.idled) return;
    this.idleTimer = window.setTimeout(() => {
      const seat = pick(this.seats);
      if (seat === undefined || !this.host.free()) return;
      this.idled = true;
      this.host.feel(seat, "think", 4000);
      this.speak(seat, "idle");
    }, 25_000);
  }

  stopWaiting() {
    window.clearTimeout(this.idleTimer);
  }
}
