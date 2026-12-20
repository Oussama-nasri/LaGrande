// The player's record across matches, and the achievements. Everything is
// kept in localStorage and seen from the human's seat (seat 0).
import type { Card, Contract, Seat, TrickRecord } from "../engine/protocol";
import { rankOf } from "./cards";

export type Difficulty = "easy" | "medium" | "hard";

const KEY = "lagrande.stats.v1";
const HUMAN: Seat = 0;
const TRICK_GAMES: Contract[] = ["diamond_rush", "kill_the_king", "cursed_eight", "last_call", "ladies_night", "greedy_hands", "la_grande"];

export interface ContractStat {
  deals: number;
  /** Sum of the player's points before the master's doubling, so deals compare fairly. */
  base: number;
  /** Deals with no points (trick games) or finished out early (Jack's Ladder). */
  clean: number;
}
export interface RivalStat { played: number; won: number; best: number | null }
export interface RecentMatch { total: number; place: number; won: boolean; diff: Difficulty; at: number }

/** What the match in progress has done so far; kept so a resumed match still counts. */
export interface MatchTrack {
  diff: Difficulty;
  /** A short match: its own record, and no whole-match achievements. */
  quick?: boolean;
  hints: number;
  /** Lowest total (ties count) after every master's eight games so far. */
  ledEveryRound: boolean;
  lastAtHalf: boolean;
  /** The human's own eight games as master. */
  masterDeals: number;
  masterPoints: number;
  masterTrickPoints: number;
}

export interface Stats {
  matches: number;
  wins: number;
  streak: number;
  bestStreak: number;
  best: number | null;
  totalPoints: number;
  deals: number;
  cleanDeals: number;
  sweeps: number;
  ladderFirsts: number;
  rivals: Record<Difficulty, RivalStat>;
  quick: { played: number; won: number; streak: number };
  games: Partial<Record<Contract, ContractStat>>;
  /** The games with at least one clean deal. */
  cleanGames: Contract[];
  recent: RecentMatch[];
  unlocked: Record<string, number>;
  lessons: number;
  current: MatchTrack | null;
}

function empty(): Stats {
  return {
    quick: { played: 0, won: 0, streak: 0 },
    matches: 0, wins: 0, streak: 0, bestStreak: 0, best: null, totalPoints: 0,
    deals: 0, cleanDeals: 0, sweeps: 0, ladderFirsts: 0,
    rivals: { easy: { played: 0, won: 0, best: null }, medium: { played: 0, won: 0, best: null }, hard: { played: 0, won: 0, best: null } },
    games: {}, cleanGames: [], recent: [], unlocked: {}, lessons: 0, current: null,
  };
}

export function loadStats(): Stats {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "null");
    if (!raw || typeof raw !== "object") return empty();
    const base = empty();
    return { ...base, ...raw, rivals: { ...base.rivals, ...raw.rivals } };
  } catch {
    return empty();
  }
}

// --- achievements ---

export type BadgeIcon = { card: Card } | { sigil: Contract } | { badge: BadgeArt };
export type BadgeArt = "sun" | "book" | "trophy" | "ghost" | "crown" | "feather" | "snow" | "arrow" | "shield" | "comet" | "eye" | "flame" | "star" | "stack" | "hands" | "constellation";

export interface Achievement {
  id: string;
  name: string;
  desc: string;
  group: string;
  /** 1 common, 2 rare, 3 legendary. */
  tier: 1 | 2 | 3;
  icon: BadgeIcon;
  /** Counting achievements: the target, and how far the player is. */
  goal?: number;
  progress?: (s: Stats) => number;
}

export const GROUPS = ["First steps", "In one deal", "As the master", "Over a match", "Rivals", "Dedication"];

export const ACHIEVEMENTS: Achievement[] = [
  { id: "first_light", group: "First steps", tier: 1, icon: { badge: "sun" }, name: "First Light", desc: "Finish your first match.", goal: 1, progress: (s) => s.matches },
  { id: "graduate", group: "First steps", tier: 1, icon: { badge: "book" }, name: "Graduate", desc: "Finish all 14 lessons.", goal: 14, progress: (s) => s.lessons },
  { id: "first_win", group: "First steps", tier: 1, icon: { badge: "trophy" }, name: "First Victory", desc: "Win a match.", goal: 1, progress: (s) => s.wins },

  { id: "royal_escape", group: "In one deal", tier: 1, icon: { card: "KH" }, name: "Royal Escape", desc: "Kill the King: hold the K♥ and never take it." },
  { id: "curse_breaker", group: "In one deal", tier: 1, icon: { card: "8C" }, name: "Curse Breaker", desc: "Cursed Eight: hold the 8♣ and never take it." },
  { id: "sprinter", group: "In one deal", tier: 1, icon: { sigil: "jacks_ladder" }, name: "Sprinter", desc: "Finish first in Jack's Ladder." },
  { id: "heartbreaker", group: "In one deal", tier: 2, icon: { card: "QH" }, name: "Heartbreaker", desc: "Ladies' Night: start with two queens or more and take none." },
  { id: "chain", group: "In one deal", tier: 2, icon: { card: "AS" }, name: "Chain Reaction", desc: "Jack's Ladder: play two aces back to back." },
  { id: "empty_hands", group: "In one deal", tier: 2, icon: { sigil: "greedy_hands" }, name: "Empty Hands", desc: "Greedy Hands as the master: take no trick at all." },
  { id: "ghost", group: "In one deal", tier: 2, icon: { badge: "ghost" }, name: "Ghost", desc: "Play a whole La Grande without taking a trick." },
  { id: "grand_sweep", group: "In one deal", tier: 3, icon: { sigil: "la_grande" }, name: "The Grand Sweep", desc: "Take all 32 cards in La Grande." },

  { id: "kind_master", group: "As the master", tier: 2, icon: { badge: "crown" }, name: "Benevolent Master", desc: "Score 0 or less over your eight games as master." },
  { id: "spotless_reign", group: "As the master", tier: 3, icon: { badge: "crown" }, name: "Spotless Reign", desc: "As master, take no points in any of your seven trick games." },

  { id: "unaided", group: "Over a match", tier: 1, icon: { badge: "eye" }, name: "Unaided", desc: "Win a match without asking for a hint." },
  { id: "low_orbit", group: "Over a match", tier: 1, icon: { badge: "feather" }, name: "Low Orbit", desc: "Finish a match with 300 points or fewer." },
  { id: "featherweight", group: "Over a match", tier: 2, icon: { badge: "feather" }, name: "Featherweight", desc: "Finish a match with 150 points or fewer." },
  { id: "comeback", group: "Over a match", tier: 2, icon: { badge: "arrow" }, name: "Comeback", desc: "Win after being last at the halfway mark (deal 16)." },
  { id: "wire", group: "Over a match", tier: 2, icon: { badge: "shield" }, name: "Wire to Wire", desc: "Lead after every master's eight games, and win." },
  { id: "landslide", group: "Over a match", tier: 2, icon: { badge: "comet" }, name: "Landslide", desc: "Win by 200 points or more." },
  { id: "absolute_zero", group: "Over a match", tier: 3, icon: { badge: "snow" }, name: "Absolute Zero", desc: "Finish a match below zero." },

  { id: "beat_navigator", group: "Rivals", tier: 2, icon: { badge: "star" }, name: "Navigators Outplayed", desc: "Win a match against the Navigators." },
  { id: "beat_astronomer", group: "Rivals", tier: 3, icon: { badge: "star" }, name: "Astronomers Humbled", desc: "Win a match against the Astronomers." },
  { id: "hat_trick", group: "Rivals", tier: 2, icon: { badge: "flame" }, name: "Hat Trick", desc: "Win three matches in a row.", goal: 3, progress: (s) => s.bestStreak },
  { id: "supernova", group: "Rivals", tier: 3, icon: { badge: "flame" }, name: "Supernova", desc: "Win five matches in a row.", goal: 5, progress: (s) => s.bestStreak },

  { id: "regular", group: "Dedication", tier: 1, icon: { badge: "stack" }, name: "Regular", desc: "Finish 10 matches.", goal: 10, progress: (s) => s.matches },
  { id: "clean_25", group: "Dedication", tier: 1, icon: { badge: "hands" }, name: "Clean Hands", desc: "Take no points in 25 trick deals.", goal: 25, progress: (s) => s.cleanDeals },
  { id: "constellation", group: "Dedication", tier: 2, icon: { badge: "constellation" }, name: "Constellation", desc: "A clean deal in all eight games: no points, or out early in Jack's Ladder.", goal: 8, progress: (s) => s.cleanGames.length },
  { id: "devotee", group: "Dedication", tier: 2, icon: { badge: "stack" }, name: "Devotee", desc: "Finish 50 matches.", goal: 50, progress: (s) => s.matches },
  { id: "clean_100", group: "Dedication", tier: 3, icon: { badge: "hands" }, name: "Spotless", desc: "Take no points in 100 trick deals.", goal: 100, progress: (s) => s.cleanDeals },
];

export const achievement = (id: string) => ACHIEVEMENTS.find((a) => a.id === id)!;

/** 0 to 1: how close a locked achievement is. Moments without a counter are 0. */
export function closeness(a: Achievement, s: Stats): number {
  if (s.unlocked[a.id]) return 1;
  if (!a.goal || !a.progress) return 0;
  return Math.min(1, a.progress(s) / a.goal);
}

/** A few locked achievements worth aiming at next: the nearest counters, then easy moments. */
export function nextGoals(s: Stats, n = 3): Achievement[] {
  const locked = ACHIEVEMENTS.filter((a) => !s.unlocked[a.id]);
  return locked
    .map((a, i) => ({ a, score: closeness(a, s) * 2 + (3 - a.tier) * 0.4 - i * 0.001 }))
    .sort((x, y) => y.score - x.score)
    .slice(0, n)
    .map((x) => x.a);
}

/** The "fair share" of a game: its points split evenly between four players. */
export const FAIR_SHARE: Record<Contract, number> = {
  diamond_rush: 10, kill_the_king: 15, cursed_eight: 15, last_call: 10,
  ladies_night: 20, greedy_hands: 10, la_grande: 80, jacks_ladder: -37.5,
};

/** −1 (much better than fair) to +1 (much worse), from a game's average. */
export function form(contract: Contract, avg: number): number {
  const par = FAIR_SHARE[contract];
  return Math.max(-1, Math.min(1, (avg - par) / Math.abs(par)));
}

export function placeOf(totals: number[], seat: Seat): number {
  return 1 + totals.filter((t, s) => s !== seat && t < totals[seat]).length;
}

// --- the recorder ---

interface DealTrack {
  contract: Contract;
  master: boolean;
  hand: Card[];
  tricks: number;
  lastHumanAce: boolean;
}

export interface MatchReport {
  total: number;
  place: number;
  newBest: boolean;
  unlocked: string[];
  streak: number;
}

export class StatsKeeper {
  stats: Stats = loadStats();
  private deal: DealTrack | null = null;
  /** The record as it was when the deal in play began, for a second chance. */
  private before: string | null = null;
  /** Unlocked during the match in progress, for its final report. */
  private thisMatch: string[] = [];

  private save() {
    localStorage.setItem(KEY, JSON.stringify(this.stats));
  }

  private unlock(ids: string[], out: string[]) {
    for (const id of ids) {
      if (this.stats.unlocked[id] || out.includes(id)) continue;
      this.stats.unlocked[id] = Date.now();
      out.push(id);
      this.thisMatch.push(id);
    }
  }

  /** Unlocks every counting achievement whose goal is reached. */
  private counters(out: string[]) {
    this.unlock(ACHIEVEMENTS.filter((a) => a.goal && a.progress && a.progress(this.stats) >= a.goal).map((a) => a.id), out);
  }

  startMatch(diff: Difficulty, quick = false) {
    this.stats.current = { diff, quick, hints: 0, ledEveryRound: true, lastAtHalf: false, masterDeals: 0, masterPoints: 0, masterTrickPoints: 0 };
    this.thisMatch = [];
    this.deal = null;
    this.save();
  }

  /** A saved match picked up again: keep its tracking if it has one. */
  resumeMatch(diff: Difficulty, quick = false) {
    if (!this.stats.current) this.startMatch(diff, quick);
    this.deal = null;
    // Nothing is written during a deal, so this is how the deal began.
    this.before = JSON.stringify(this.stats);
  }

  /** Forgets the deal just finished: it is about to be played again. */
  rollback() {
    if (this.before) this.stats = JSON.parse(this.before);
    this.thisMatch = this.thisMatch.filter((id) => this.stats.unlocked[id]);
    this.save();
  }

  hint() {
    if (this.stats.current) this.stats.current.hints++;
  }

  lessons(count: number): string[] {
    const out: string[] = [];
    this.stats.lessons = Math.max(this.stats.lessons, count);
    this.counters(out);
    if (out.length) this.save();
    return out;
  }

  contract(contract: Contract, master: Seat, hand: Card[]) {
    this.before = JSON.stringify(this.stats);
    this.deal = { contract, master: master === HUMAN, hand: [...hand], tricks: 0, lastHumanAce: false };
  }

  trick(t: TrickRecord) {
    if (this.deal && t.winner === HUMAN) this.deal.tricks++;
  }

  /** Jack's Ladder: a card laid on the rows. */
  ladderCard(seat: Seat, card: Card): string[] {
    const out: string[] = [];
    if (!this.deal) return out;
    const ace = rankOf(card) === "A";
    if (seat === HUMAN) {
      if (ace && this.deal.lastHumanAce) this.unlock(["chain"], out);
      this.deal.lastHumanAce = ace;
    } else this.deal.lastHumanAce = false;
    if (out.length) this.save();
    return out;
  }

  dealEnded(contract: Contract, points: number[], totals: number[], dealNumber: number, master: Seat, sweptBy: Seat | null): string[] {
    const out: string[] = [];
    const s = this.stats;
    const mine = points[HUMAN];
    const isMaster = master === HUMAN;
    const base = isMaster ? mine / 2 : mine;
    const trickGame = TRICK_GAMES.includes(contract);
    const clean = trickGame ? mine <= 0 : mine < 0;

    s.deals++;
    const g = (s.games[contract] ??= { deals: 0, base: 0, clean: 0 });
    g.deals++;
    g.base += base;
    if (clean) {
      g.clean++;
      if (!s.cleanGames.includes(contract)) s.cleanGames.push(contract);
    }
    if (trickGame && clean) s.cleanDeals++;
    if (sweptBy === HUMAN) {
      s.sweeps++;
      this.unlock(["grand_sweep"], out);
    }
    if (contract === "jacks_ladder" && base === -100) {
      s.ladderFirsts++;
      this.unlock(["sprinter"], out);
    }

    // Moments that need the hand the deal started with.
    const d = this.deal?.contract === contract ? this.deal : null;
    if (d) {
      if (contract === "kill_the_king" && d.hand.includes("KH") && mine === 0) this.unlock(["royal_escape"], out);
      if (contract === "cursed_eight" && d.hand.includes("8C") && mine === 0) this.unlock(["curse_breaker"], out);
      if (contract === "ladies_night" && d.hand.filter((c) => rankOf(c) === "Q").length >= 2 && mine === 0) this.unlock(["heartbreaker"], out);
      if (contract === "greedy_hands" && isMaster && d.tricks === 0) this.unlock(["empty_hands"], out);
      if (contract === "la_grande" && d.tricks === 0) this.unlock(["ghost"], out);
    }
    this.deal = null;

    const m = s.current;
    if (m) {
      if (isMaster) {
        m.masterDeals++;
        m.masterPoints += mine;
        if (trickGame) m.masterTrickPoints += Math.max(0, mine);
        if (m.masterDeals === 8) {
          if (m.masterPoints <= 0) this.unlock(["kind_master"], out);
          if (m.masterTrickPoints === 0) this.unlock(["spotless_reign"], out);
        }
      }
      if (dealNumber % 8 === 0 && totals[HUMAN] > Math.min(...totals)) m.ledEveryRound = false;
      if (dealNumber === 16) m.lastAtHalf = totals[HUMAN] === Math.max(...totals) && totals[HUMAN] > Math.min(...totals);
    }

    this.counters(out);
    this.save();
    return out;
  }

  matchEnded(totals: number[], winners: Seat[]): { unlocked: string[]; report: MatchReport } {
    const out: string[] = [];
    const s = this.stats;
    const m = s.current ?? { diff: "medium" as Difficulty, hints: 1, ledEveryRound: false, lastAtHalf: false, masterDeals: 0, masterPoints: 0, masterTrickPoints: 0 };
    const total = totals[HUMAN];
    const won = winners.includes(HUMAN);
    const place = placeOf(totals, HUMAN);
    if (m.quick) {
      // Four games say little about a total: only wins are kept.
      s.quick.played++;
      s.quick.streak = won ? s.quick.streak + 1 : 0;
      if (won) s.quick.won++;
      s.current = null;
      this.save();
      const report: MatchReport = { total, place, newBest: false, unlocked: [...this.thisMatch], streak: s.quick.streak };
      this.thisMatch = [];
      return { unlocked: out, report };
    }
    const newBest = s.best === null || total < s.best;

    s.matches++;
    s.totalPoints += total;
    if (newBest) s.best = total;
    const r = s.rivals[m.diff];
    r.played++;
    if (r.best === null || total < r.best) r.best = total;
    if (won) {
      s.wins++;
      r.won++;
      s.streak++;
      s.bestStreak = Math.max(s.bestStreak, s.streak);
    } else s.streak = 0;
    s.recent = [{ total, place, won, diff: m.diff, at: Date.now() }, ...s.recent].slice(0, 10);

    if (total <= 300) this.unlock(["low_orbit"], out);
    if (total <= 150) this.unlock(["featherweight"], out);
    if (total < 0) this.unlock(["absolute_zero"], out);
    if (won) {
      const others = totals.filter((_, i) => i !== HUMAN);
      if (m.hints === 0) this.unlock(["unaided"], out);
      if (m.lastAtHalf) this.unlock(["comeback"], out);
      if (m.ledEveryRound) this.unlock(["wire"], out);
      if (Math.min(...others) - total >= 200) this.unlock(["landslide"], out);
      if (m.diff === "medium") this.unlock(["beat_navigator"], out);
      if (m.diff === "hard") this.unlock(["beat_astronomer"], out);
    }
    this.counters(out);
    s.current = null;
    this.save();
    const report: MatchReport = { total, place, newBest: newBest && s.matches > 1, unlocked: [...this.thisMatch], streak: s.streak };
    this.thisMatch = [];
    return { unlocked: out, report };
  }

  reset() {
    const lessons = this.stats.lessons;
    this.stats = { ...empty(), lessons };
    this.save();
  }
}
