// Tonight's hand: one deal a day, the same cards and opponents for everyone.
// The date is the deal, so a link with a date and a score is a full challenge
// and needs no server.
import type { Contract, Seat } from "../engine/protocol";

const KEY = "lagrande.daily.v1";
const GAMES: Contract[] = ["kill_the_king", "ladies_night", "diamond_rush", "cursed_eight", "greedy_hands", "last_call", "la_grande"];

export interface DailyResult {
  points: number;
  ai: number;
  rounds: ("hit" | "took" | "clear")[];
}

export interface DailyRecord {
  /** The last night played, its first result, and the run of nights. */
  date: string | null;
  result: DailyResult | null;
  streak: number;
  best: number;
}

export interface DailyView {
  date: string;
  contract: Contract;
  /** A friend's score to beat, from a challenge link. */
  friend: number | null;
  /** Set once the hand is over. */
  result: DailyResult | null;
  /** The first try tonight is the one that counts. */
  counted: boolean;
}

export interface Challenge {
  date: string;
  points: number;
}

const pad = (n: number) => String(n).padStart(2, "0");
const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const today = () => iso(new Date());
const dayBefore = (date: string) => {
  const [y, m, d] = date.split("-").map(Number);
  return iso(new Date(y, m - 1, d - 1));
};

/** The deal of a date. */
export function dailyDeal(date: string): { seed: number; master: Seat; contract: Contract } {
  const [y, m, d] = date.split("-").map(Number);
  const day = Math.round(Date.UTC(y, m - 1, d) / 86_400_000);
  let h = 2166136261;
  for (const ch of `lagrande:${date}`) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  return { seed: h, master: (h >>> 9) % 4, contract: GAMES[day % GAMES.length] };
}

export function loadDaily(): DailyRecord {
  const none: DailyRecord = { date: null, result: null, streak: 0, best: 0 };
  try {
    return { ...none, ...JSON.parse(localStorage.getItem(KEY) ?? "{}") };
  } catch {
    return none;
  }
}

/** The run of nights as it stands: broken once a night was missed. */
export const liveStreak = (r: DailyRecord) => (r.date === today() || r.date === dayBefore(today()) ? r.streak : 0);

/** Keeps tonight's first result. Returns null when this one does not count. */
export function recordDaily(date: string, result: DailyResult): DailyRecord | null {
  const r = loadDaily();
  if (date !== today() || r.date === date) return null;
  const streak = r.date === dayBefore(date) ? r.streak + 1 : 1;
  const next = { date, result, streak, best: Math.max(r.best, streak) };
  localStorage.setItem(KEY, JSON.stringify(next));
  return next;
}

/** `?hand=2026-12-12.15`: a night and the score to beat. */
export function challengeFromUrl(): Challenge | null {
  const m = /^(\d{4}-\d{2}-\d{2})\.(-?\d{1,4})$/.exec(new URLSearchParams(location.search).get("hand") ?? "");
  if (!m || Number.isNaN(Date.parse(m[1]))) return null;
  return { date: m[1], points: Number(m[2]) };
}

export const challengeLink = (date: string, points: number) => `${location.origin}${location.pathname}?hand=${date}.${points}`;
