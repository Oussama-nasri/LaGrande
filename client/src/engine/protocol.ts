// TypeScript mirror of the engine's JSON (serde) types. The same shapes will
// come from the server over WebSockets, so the UI never cares which it talks to.

export type Seat = number;

/** A card such as "10H", "KS", "7D". */
export type Card = string;

export type Contract =
  | "diamond_rush"
  | "kill_the_king"
  | "cursed_eight"
  | "last_call"
  | "ladies_night"
  | "greedy_hands"
  | "la_grande"
  | "jacks_ladder";

export type Phase = "choosing_contract" | "playing" | "finished";

export type Action =
  | { type: "choose_contract"; value: Contract }
  | { type: "play_card"; value: Card }
  | { type: "pass" };

export interface TrickRecord {
  leader: Seat;
  cards: Card[];
  winner: Seat;
  /** Points the winner received, the master's doubling included. */
  points: number;
}

export interface PlayerView {
  seat: Seat;
  phase: Phase;
  master: Seat;
  dealer: Seat;
  masters_completed: number;
  deals_played: number;
  /** 32, or 4 in a quick match. */
  total_deals: number;
  remaining: Contract[];
  contract: Contract | null;
  hand: Card[];
  hand_sizes: number[];
  to_play: Seat | null;
  leader: Seat | null;
  current_trick: [Seat, Card][];
  tricks: TrickRecord[];
  /** Collected cards. Empty for humans: piles stay face down. */
  taken: Card[][];
  /** Tricks each seat has won in the current deal. */
  tricks_won: number[];
  /** Jack's Ladder: the cards laid in the rows. */
  table: Card[];
  finished: Seat[];
  moves: [Seat, Card | null][];
  deal_points: number[];
  totals: number[];
  /** Points over the last three finished games. */
  recent_points: number[];
  legal: Action[];
}

export type GameEvent =
  | { event: "hands_dealt"; master: Seat; dealer: Seat }
  | { event: "contract_chosen"; master: Seat; contract: Contract }
  | { event: "card_played"; seat: Seat; card: Card }
  | { event: "passed"; seat: Seat }
  | { event: "player_finished"; seat: Seat; place: number; points: number }
  | { event: "trick_completed"; trick: TrickRecord }
  | { event: "took_everything"; seat: Seat; points: number }
  /** `resets`: who landed exactly on 500, 1000 or 1500 and went back to 0 (already in `totals`). */
  | { event: "deal_ended"; contract: Contract; points: number[]; totals: number[]; resets: Seat[] }
  | { event: "master_changed"; master: Seat }
  | { event: "match_ended"; totals: number[]; winners: Seat[] };

export interface EngineState {
  view: PlayerView;
  current_player: Seat | null;
  finished: boolean;
}

export interface StepResult {
  seat?: Seat;
  action?: Action;
  events: GameEvent[];
  state: EngineState;
}

export interface ContractInfo {
  id: Contract;
  index: number;
  name: string;
  description: string;
  trick_game: boolean;
  base_total: number;
}

export interface DealSummary {
  master: Seat;
  contract: Contract;
  initial_hands: Card[][];
  moves: [Seat, Card | null][];
  tricks: TrickRecord[];
  finish_order: Seat[];
  swept_by?: Seat | null;
  base_points: number[];
  points: number[];
  /** Who landed exactly on 500, 1000 or 1500 and went back to 0. */
  resets: Seat[];
}

export interface SavedGame {
  seed: number;
  first_master: Seat;
  human: Seat;
  bots: string[];
  /** A short match of four games. */
  quick?: boolean;
  log: [Seat, Action][];
}

/** The draw for the first master: each round's cards (null = sat out), and the winner. */
export interface Draw {
  rounds: (Card | null)[][];
  master: Seat;
}

export type Request =
  | { cmd: "contracts" }
  | { cmd: "draw"; seed: number }
  | { cmd: "new"; seed: number; human: Seat; bots: string[]; first_master?: Seat; quick?: boolean; opening?: Contract }
  | { cmd: "restore"; saved: SavedGame }
  | { cmd: "state" }
  | { cmd: "act"; action: Action }
  | { cmd: "bot_step" }
  | { cmd: "hint" }
  | { cmd: "history" }
  | { cmd: "save" };

// ---------------------------------------------------------------------------
// Online play: the messages to and from the room server
// (crates/server/src/protocol.rs).
// ---------------------------------------------------------------------------

export type ClientMsg =
  | { type: "create"; name: string; face: string }
  | { type: "join"; room: string; name: string; face: string }
  | { type: "face"; face: string }
  | { type: "react"; react: number }
  | { type: "say"; text: string }
  | { type: "rejoin"; room: string; token: string }
  | { type: "start"; quick: boolean }
  | { type: "act"; action: Action }
  | { type: "hint" }
  | { type: "history" }
  | { type: "takeover"; seat: Seat }
  | { type: "leave" }
  | { type: "ping" };

export type SeatKind = "empty" | "human" | "bot";

export interface SeatInfo {
  kind: SeatKind;
  /** Bots have none: each browser names them in its own language. */
  name: string | null;
  /** The code of the face they made, if any. Servers from before faces send none. */
  face?: string | null;
  connected: boolean;
  /** How long ago the player lost their connection, when the message was sent. */
  away_ms: number | null;
  /** A bot plays for this player until they come back. */
  standin: boolean;
}

/** A message between friends, as the room keeps it. */
export interface ChatLine {
  seat: Seat;
  /** The writer's name then: before the match, seats change hands. */
  name: string;
  text: string;
  /** When the server got it (ms). */
  at: number;
}

export interface RoomInfo {
  room: string;
  you: Seat;
  host: Seat;
  seats: SeatInfo[];
  playing: boolean;
}

export type ErrorCode =
  | "bad_request"
  | "no_room"
  | "room_full"
  | "already_started"
  | "bad_token"
  | "not_in_room"
  | "not_host"
  | "not_playing"
  | "not_your_turn"
  | "illegal"
  | "too_soon"
  | "too_fast"
  | "busy";

export type ServerMsg =
  | { type: "joined"; room: string; seat: Seat; token: string }
  | ({ type: "room" } & RoomInfo)
  | { type: "started"; draw: Draw; state: EngineState }
  | { type: "step"; seat: Seat; action: Action; events: GameEvent[]; state: EngineState }
  | { type: "resume"; state: EngineState }
  | { type: "hint"; action: Action }
  | { type: "history"; deals: DealSummary[] }
  | { type: "react"; seat: Seat; react: number }
  | ({ type: "say" } & ChatLine)
  | { type: "chat"; lines: ChatLine[] }
  | { type: "left" }
  | { type: "pong" }
  | { type: "error"; code: ErrorCode; message: string };
