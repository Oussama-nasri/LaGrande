// The night owl: reads a finished deal and decides what is worth teaching now.
// Lessons are never pushed in order for their own sake; what happened at the
// table picks them. Each lesson is a star: lit once the lesson is done, and
// blazing once the same thing was done in a real game.
import type { Card, Contract, DealSummary, Seat } from "../engine/protocol";
import { cardCost, strength, strongest } from "./aids";
import { rankOf, suitOf } from "./cards";
import { LESSONS } from "./lessons";
import { legalForTrick, trickPoints } from "./rules";

const KEY = "lagrande.coach.v1";

/** The lesson that teaches each game. */
export const GAME_LESSON: Record<Contract, string> = {
  diamond_rush: "points",
  kill_the_king: "king",
  cursed_eight: "eight",
  ladies_night: "queens",
  last_call: "last",
  greedy_hands: "greedy",
  la_grande: "grande",
  jacks_ladder: "jacks",
};

/** The costliest round of a deal that another legal card would have avoided. */
export interface Moment {
  /** Round, from 0, and how many of the deal's moves came before the player's card. */
  round: number;
  move: number;
  card: Card;
  /** The card that would have stayed under, as the others' cards fell. */
  alt: Card;
  /** What it cost: the costly cards taken, and the points before doubling. */
  took: Card[];
  points: number;
}

export interface Review {
  moment: Moment | null;
  /** Lessons this deal called for, with how badly. */
  needs: Record<string, number>;
  /** Lessons done for real in this deal. */
  proven: string[];
  /** One mark per round: the player took points, took nothing costly, or stayed clear. */
  rounds: ("hit" | "took" | "clear")[];
}

export function reviewDeal(deal: DealSummary, me: Seat): Review {
  const { contract } = deal;
  const needs: Record<string, number> = {};
  const proven = new Set<string>();
  const need = (id: string, n: number) => (needs[id] = (needs[id] ?? 0) + n);
  const base = deal.base_points[me];
  if (deal.master === me && deal.points[me] <= 0) proven.add("master");
  const review: Review = { moment: null, needs, proven: [], rounds: [] };

  if (contract === "jacks_ladder") {
    const place = deal.finish_order.indexOf(me);
    if (place === 0 || place === 1) proven.add("jacks");
    else need("jacks", 2);
    deal.moves.forEach(([seat, card], i) => {
      const next = deal.moves[i + 1];
      if (seat === me && card && rankOf(card) === "A" && next?.[0] === me && next[1]) proven.add("aces");
      if (seat === me && !card) need("aces", 1);
    });
    review.proven = [...proven];
    return review;
  }

  const hand = [...deal.initial_hands[me]];
  let tookAll = true;
  deal.tricks.forEach((trick, round) => {
    const plays = trick.cards.map((card, i) => ({ seat: (trick.leader + i) % 4, card }));
    const at = plays.findIndex((p) => p.seat === me);
    const card = plays[at].card;
    const before = plays.slice(0, at);
    const legal = legalForTrick(hand, before);
    const points = trickPoints(contract, trick.cards, round === 7);
    const mine = trick.winner === me;
    const led = suitOf(plays[0].card);
    const wouldTake = (c: Card) => strongest(plays.map((p) => (p.seat === me ? { seat: me, card: c } : p)))!.seat === me;

    review.rounds.push(!mine ? "clear" : points ? "hit" : "took");
    if (mine && !points) proven.add("trick");
    if (!mine && points && at === 0) proven.add("lead");
    if (!mine && points && at > 0 && suitOf(card) === led && legal.some(wouldTake)) proven.add("order");
    if (at > 0 && suitOf(card) !== led) {
      proven.add("follow");
      const costly = legal.filter((c) => cardCost(contract, c) > cardCost(contract, card));
      if (costly.length) need("points", 2);
    }
    // Sweeping La Grande is taking on purpose: no advice against that.
    const sweeping = contract === "la_grande" && tookAll && (round >= 3 || deal.swept_by === me);
    if (mine && points >= 15 && !sweeping) {
      const under = legal.filter((c) => !wouldTake(c)).sort((a, b) => strength(b) - strength(a));
      if (at === 0) need("lead", 2);
      else if (under.length) {
        need("order", 2);
        if (!review.moment || points > review.moment.points) {
          review.moment = { round, move: round * 4 + at, card, alt: under[0], took: trick.cards.filter((c) => cardCost(contract, c) > 0), points };
        }
      }
    }
    if (!mine) tookAll = false;
    hand.splice(hand.indexOf(card), 1);
  });

  const lesson = GAME_LESSON[contract];
  const rounds = deal.tricks.filter((x) => x.winner === me).length;
  if (base <= 0) proven.add("points");
  const good = contract === "greedy_hands" ? rounds <= 2 : contract === "la_grande" ? base < 80 : base <= 0;
  if (!good) need(lesson, base >= 20 ? 2 : 1);
  else if (lesson !== "points") proven.add(lesson);
  review.proven = [...proven];
  return review;
}

export interface CoachState {
  /** Lessons done for real in a game. */
  proven: string[];
  needs: Record<string, number>;
  /** Hands compared with the AI playing the same cards. */
  duels: { played: number; held: number };
  /** The match that already had its second chance. */
  rewound: number | null;
}

const empty = (): CoachState => ({ proven: [], needs: {}, duels: { played: 0, held: 0 }, rewound: null });

export class CoachKeeper {
  state: CoachState = empty();

  constructor() {
    try {
      this.state = { ...empty(), ...JSON.parse(localStorage.getItem(KEY) ?? "{}") };
    } catch {
      // start afresh
    }
  }

  save() {
    localStorage.setItem(KEY, JSON.stringify(this.state));
  }

  need(id: string, n: number) {
    this.state = { ...this.state, needs: { ...this.state.needs, [id]: (this.state.needs[id] ?? 0) + n } };
    this.save();
  }

  /** Marks lessons as done for real; returns the new ones. */
  prove(ids: string[]): string[] {
    const fresh = ids.filter((id) => !this.state.proven.includes(id));
    if (fresh.length) {
      const needs = { ...this.state.needs };
      for (const id of fresh) delete needs[id];
      this.state = { ...this.state, proven: [...this.state.proven, ...fresh], needs };
      this.save();
    }
    return fresh;
  }

  /** A finished lesson answers the need for it. */
  learned(id: string) {
    const needs = { ...this.state.needs };
    delete needs[id];
    this.state = { ...this.state, needs };
    this.save();
  }

  duel(held: boolean) {
    const { played, held: n } = this.state.duels;
    this.state = { ...this.state, duels: { played: played + 1, held: n + (held ? 1 : 0) } };
    this.save();
  }
}

/**
 * The lesson to offer: the one the player's games call for most, else the next
 * unlit star. What was already done in a real game needs no lesson, unless it
 * went wrong since. `only` keeps it to lessons that fit the moment.
 */
export function pickLesson(state: CoachState, done: string[], only: (id: string) => boolean = () => true): { id: string; needed: boolean } | null {
  const open = LESSONS.map((l) => l.id).filter((id) => !done.includes(id) && only(id) && (!state.proven.includes(id) || (state.needs[id] ?? 0) > 0));
  if (!open.length) return null;
  const best = open.reduce((a, b) => ((state.needs[b] ?? 0) > (state.needs[a] ?? 0) ? b : a));
  return { id: best, needed: (state.needs[best] ?? 0) > 0 };
}

/** Every lesson done: the next one to do for real. */
export const nextMission = (state: CoachState): string | null => LESSONS.find((l) => !state.proven.includes(l.id))?.id ?? null;
