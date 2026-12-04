import type { Card, Contract, Phase, PlayerView, Seat } from "../engine/protocol";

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
  lastTrick: { winner: Seat; cards: Card[] } | null;
  tricksWon: number[];
  finished: Seat[];
  totals: number[];
  toPlay: Seat | null;
  /** The human's legal cards when it is their turn to play, else null. */
  playable: Card[] | null;
  /** True when the human may (must) pass in Jack's Ladder. */
  mustPass: boolean;
}

export function modelFromView(view: PlayerView, names: string[]): TableModel {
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
    lastTrick: last ? { winner: last.winner, cards: [...last.cards] } : null,
    tricksWon: [...(view.tricks_won ?? [0, 0, 0, 0])],
    finished: [...view.finished],
    totals: [...view.totals],
    toPlay: view.phase === "choosing_contract" ? view.master : view.to_play,
    playable,
    mustPass: myTurn && view.legal.length === 1 && view.legal[0].type === "pass",
  };
}

export function cloneModel(m: TableModel): TableModel {
  return {
    ...m,
    hand: [...m.hand],
    handSizes: [...m.handSizes],
    trick: [...m.trick],
    ladder: [...m.ladder],
    lastTrick: m.lastTrick ? { winner: m.lastTrick.winner, cards: [...m.lastTrick.cards] } : null,
    tricksWon: [...m.tricksWon],
    finished: [...m.finished],
    totals: [...m.totals],
    playable: m.playable ? [...m.playable] : null,
  };
}
