import type { Card, Contract, Phase, PlayerView, Seat } from "../engine/protocol";
import type { Help } from "./aids";
import type { Who } from "../ui/faces";
import { marksOf, type Mark } from "./marks";

/** Everything the table draws. Built from a PlayerView, then stepped by events. */
export interface TableModel {
  human: Seat;
  names: string[];
  phase: Phase;
  contract: Contract | null;
  master: Seat;
  dealer: Seat;
  hand: Card[];
  handSizes: number[];
  trick: { seat: Seat; card: Card }[];
  ladder: Card[];
  /** The only collected cards anyone may see: the last trick, and who took it. */
  lastTrick: LastTrick | null;
  tricksWon: number[];
  finished: Seat[];
  totals: number[];
  /** Whose face goes on the plate, by seat: null for people who made none. */
  faces: (Who | null)[];
  /** Who leads the match and who is on form, by seat. */
  marks: (Mark | null)[];
  toPlay: Seat | null;
  /** The human's legal cards when it is their turn to play, else null. */
  playable: Card[] | null;
  /** Whether the human may pass in Jack's Ladder (see [[passingFor]]). */
  passing: Passing;
  /** Lessons that are not about masters leave out the master's tag. */
  hideMaster?: boolean;
  /** Card help to draw on the cards (see aids.ts). Unset: none. */
  help?: Exclude<Help, "off">;
}

/** "must": no card fits. "may": only aces fit, so the human may hold them back. */
export type Passing = null | "must" | "may";

export function passingFor(view: PlayerView): Passing {
  if (!view.legal.some((a) => a.type === "pass")) return null;
  return view.legal.length === 1 ? "must" : "may";
}

/** A finished trick: who led it, the cards in play order, who took it. */
export interface LastTrick {
  leader: Seat;
  winner: Seat;
  cards: Card[];
}

export function modelFromView(view: PlayerView, names: string[], faces: (Who | null)[]): TableModel {
  const myTurn = view.to_play === view.seat && view.phase === "playing";
  const playable = myTurn
    ? view.legal.flatMap((a) => (a.type === "play_card" ? [a.value] : []))
    : null;
  const last = view.tricks.length > 0 ? view.tricks[view.tricks.length - 1] : null;
  return {
    human: view.seat,
    names,
    phase: view.phase,
    contract: view.contract,
    master: view.master,
    dealer: view.dealer,
    hand: [...view.hand],
    handSizes: [...view.hand_sizes],
    trick: view.current_trick.map(([seat, card]) => ({ seat, card })),
    ladder: [...view.table],
    lastTrick: last ? { leader: last.leader, winner: last.winner, cards: [...last.cards] } : null,
    tricksWon: [...(view.tricks_won ?? [0, 0, 0, 0])],
    finished: [...view.finished],
    totals: [...view.totals],
    faces,
    marks: marksOf(view),
    toPlay: view.phase === "choosing_contract" ? view.master : view.to_play,
    playable,
    passing: myTurn ? passingFor(view) : null,
  };
}

/**
 * How far the game on the table has come, 0 to 1. The last trick is played at 1:
 * by then Last Call's sun has set, and La Grande's eclipse is total.
 */
export function progressOf(m: TableModel): number {
  if (m.contract === "jacks_ladder") return m.ladder.length / 32;
  return Math.min(1, m.tricksWon.reduce((a, b) => a + b, 0) / 7);
}

export function cloneModel(m: TableModel): TableModel {
  return {
    ...m,
    hand: [...m.hand],
    handSizes: [...m.handSizes],
    trick: [...m.trick],
    ladder: [...m.ladder],
    lastTrick: m.lastTrick ? { ...m.lastTrick, cards: [...m.lastTrick.cards] } : null,
    tricksWon: [...m.tricksWon],
    finished: [...m.finished],
    totals: [...m.totals],
    marks: [...m.marks],
    playable: m.playable ? [...m.playable] : null,
  };
}
