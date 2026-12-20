//! The messages between a browser and the server, as JSON over a WebSocket.
//! `client/src/engine/protocol.ts` mirrors these types.
//!
//! Game data (`PlayerView`, `Action`, `Event`, ...) uses the engine's own serde
//! format, the same one the offline client gets from the WASM engine, so the
//! table code does not care where a step came from.

use lagrande_core::draw::Draw;
use lagrande_core::view::PlayerView;
use lagrande_core::{Action, DealSummary, Event, Seat};
use serde::{Deserialize, Serialize};

/// What a browser asks for.
#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(tag = "type", rename_all = "snake_case")]
pub enum ClientMsg {
    /// Opens a new room with the sender in seat 0, as its host.
    Create {
        name: String,
        /// The face they made, as a short code only browsers can read.
        #[serde(default)]
        face: String,
    },
    /// Takes the first free seat of a room that has not started.
    Join {
        room: String,
        name: String,
        #[serde(default)]
        face: String,
    },
    /// The sender changed their face.
    Face { face: String },
    /// The sender's face makes a gesture, or says a short line, for the others
    /// to see. Only the number travels: each browser knows the words in its
    /// own language (see [`crate::room::REACTIONS`]).
    React { react: u8 },
    /// Writes to everyone in the room (see [`crate::room::Room::say`]).
    Say { text: String },
    /// Takes back a seat after a lost connection or a page reload.
    Rejoin { room: String, token: String },
    /// The host starts the match (or a rematch). Empty seats get bots.
    Start {
        /// A short match of four games instead of 32.
        #[serde(default)]
        quick: bool,
    },
    /// Plays the sender's action.
    Act { action: Action },
    /// A suggested action for the sender.
    Hint,
    /// Every finished deal, for the score sheet.
    History,
    /// Lets a bot play for a player who has been away for a while.
    Takeover { seat: Seat },
    /// Leaves the room for good.
    Leave,
    /// Keeps the connection open: API Gateway closes idle ones after 10 minutes.
    Ping,
}

/// What the server sends.
#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
#[serde(tag = "type", rename_all = "snake_case")]
pub enum ServerMsg {
    /// The sender has a seat. Keep `token`: it takes the seat back after a reload.
    Joined {
        room: String,
        seat: Seat,
        token: String,
    },
    /// Who sits where. Sent to everyone whenever it changes.
    Room(RoomInfo),
    /// A match began: the draw for the first master, then each player's view.
    Started {
        draw: Draw,
        state: GameState,
    },
    /// One action and what followed, seen from the receiver's seat.
    Step {
        seat: Seat,
        action: Action,
        events: Vec<Event>,
        state: GameState,
    },
    /// The match as it stands, after a rejoin.
    Resume {
        state: GameState,
    },
    Hint {
        action: Action,
    },
    History {
        deals: Vec<DealSummary>,
    },
    /// A player's gesture or short line (see [`ClientMsg::React`]).
    React {
        seat: Seat,
        react: u8,
    },
    /// A player wrote something. The writer gets it too: that is how their
    /// browser knows it arrived.
    Say(ChatLine),
    /// What was written so far, for a player who joins or comes back.
    Chat {
        lines: Vec<ChatLine>,
    },
    /// The sender left the room.
    Left,
    Pong,
    Error {
        code: ErrorCode,
        message: String,
    },
}

/// The same shape as the offline engine's `EngineState`.
#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
pub struct GameState {
    pub view: PlayerView,
    pub current_player: Option<Seat>,
    pub finished: bool,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
pub struct ChatLine {
    pub seat: Seat,
    /// The writer's name then: before the match, seats change hands.
    pub name: String,
    pub text: String,
    /// When the server got it (ms).
    pub at: u64,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
pub struct RoomInfo {
    pub room: String,
    /// The receiver's seat.
    pub you: Seat,
    pub host: Seat,
    pub seats: Vec<SeatInfo>,
    /// A match is being played (or has just finished).
    pub playing: bool,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
pub struct SeatInfo {
    pub kind: SeatKind,
    /// The player's name; bots are named by each browser in its own language.
    pub name: Option<String>,
    /// The player's face code, if they made one; bots have their own faces.
    #[serde(default)]
    pub face: Option<String>,
    pub connected: bool,
    /// How long ago the player lost their connection, in milliseconds.
    pub away_ms: Option<u64>,
    /// A bot is playing for this player until they come back.
    pub standin: bool,
}

#[derive(Clone, Copy, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum SeatKind {
    Empty,
    Human,
    Bot,
}

#[derive(Clone, Copy, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum ErrorCode {
    BadRequest,
    NoRoom,
    RoomFull,
    AlreadyStarted,
    BadToken,
    NotInRoom,
    NotHost,
    NotPlaying,
    NotYourTurn,
    Illegal,
    TooSoon,
    TooFast,
    Busy,
}

impl ServerMsg {
    pub fn error(code: ErrorCode, message: impl Into<String>) -> ServerMsg {
        ServerMsg::Error {
            code,
            message: message.into(),
        }
    }
}
