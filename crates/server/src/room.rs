//! A room: four seats, the players in them, and the match they play.
//!
//! Everything here is pure: no sockets, no clock, no database. Each method
//! changes the room and returns the messages to send. The local server and the
//! AWS Lambda wrap the same code with their own I/O, and the tests drive it
//! directly.
//!
//! The match is stored as its seed and move log, never as the full state: the
//! engine is deterministic, so replaying the log rebuilds it exactly. That
//! keeps a stored room a few kilobytes, well inside DynamoDB's 400 KB item limit.

use std::sync::Arc;

use lagrande_core::bot::{bot_by_name, Bot, HeuristicBot};
use lagrande_core::draw::draw_for_master;
use lagrande_core::nn::{NeuralBot, PolicyValueNet};
use lagrande_core::target::{TargetingBot, Temper};
use lagrande_core::{Action, Match, RuleConfig, Seat, NUM_PLAYERS};
use serde::{Deserialize, Serialize};

use crate::protocol::{ChatLine, ErrorCode, GameState, RoomInfo, SeatInfo, SeatKind, ServerMsg};

/// A connection, as the transport names it (API Gateway's connectionId).
pub type ConnId = String;

/// How long a player must be gone before the others may hand their seat to a bot.
pub const TAKEOVER_AFTER_MS: u64 = 30_000;
/// Rooms untouched this long are deleted (DynamoDB's TTL does it in production).
pub const ROOM_TTL_SECS: u64 = 24 * 60 * 60;
/// Longest face code. A face is at most one character for each of its parts.
const MAX_FACE: usize = 40;

/// Reactions are numbered below this. The browsers hold the list (gestures
/// and short lines), so new ones need no new server.
pub const REACTIONS: u8 = 32;
/// The shortest time between two reactions of one player; quicker ones are dropped.
pub const REACT_GAP_MS: u64 = 1000;
/// Longest message, in characters.
pub const MAX_TEXT: usize = 140;
/// How many messages a room keeps, for players who join late or reconnect.
pub const CHAT_KEPT: usize = 30;
/// One player may write this many messages in [`CHAT_WINDOW_MS`]. The browser
/// stops one earlier, so only somebody else's program ever meets this limit.
pub const CHAT_BURST: usize = 6;
pub const CHAT_WINDOW_MS: u64 = 10_000;
/// Longest player name, in characters.
pub const MAX_NAME: usize = 14;

/// The bots that fill empty seats.
pub struct Bots {
    net: Option<Arc<PolicyValueNet>>,
}

impl Bots {
    /// The network bot when a model is given (the Navigator), else the heuristic one.
    pub fn new(net: Option<Arc<PolicyValueNet>>) -> Bots {
        Bots { net }
    }

    fn make(&self, temper: Temper, seed: u64) -> Box<dyn Bot> {
        match &self.net {
            Some(net) => Box::new(TargetingBot::with_temper(
                NeuralBot::new(net.clone(), "nn", seed),
                temper,
                seed,
            )),
            None => bot_by_name(&format!("{}:heuristic", temper.prefix()), seed)
                .expect("the heuristic bot exists"),
        }
    }
}

/// One message for one connection.
#[derive(Clone, Debug, PartialEq)]
pub struct Out {
    pub to: ConnId,
    pub msg: ServerMsg,
}

/// What a change asks the transport to do besides sending messages.
#[derive(Debug, Default)]
pub struct Effects {
    pub out: Vec<Out>,
    /// Connections that now belong to a seat of this room.
    pub bind: Vec<(ConnId, Seat)>,
    /// Connections that no longer belong to it.
    pub unbind: Vec<ConnId>,
    /// Nobody is left: delete the room.
    pub delete: bool,
}

impl Effects {
    fn send(&mut self, to: &ConnId, msg: ServerMsg) {
        self.out.push(Out {
            to: to.clone(),
            msg,
        });
    }
}

pub type Failure = (ErrorCode, String);

fn fail<T>(code: ErrorCode, message: &str) -> Result<T, Failure> {
    Err((code, message.to_string()))
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum SeatState {
    Empty,
    Human(Human),
    Bot,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
pub struct Human {
    pub name: String,
    /// The code of the face they made (see [`clean_face`]).
    #[serde(default)]
    pub face: Option<String>,
    /// Proves the seat is theirs when they reconnect. Empty once they left.
    pub token: String,
    pub conn: Option<ConnId>,
    /// When the connection was lost (ms), while it is lost.
    pub away_since: Option<u64>,
    /// A bot plays for them until they come back.
    pub standin: bool,
    /// They left for good: a bot keeps playing, and the token is gone.
    pub left: bool,
    /// When they last reacted (ms), to keep a stream of them off the table.
    #[serde(default)]
    pub reacted: u64,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
pub struct GameRecord {
    pub seed: u64,
    pub first_master: Seat,
    /// A short match of four games.
    #[serde(default)]
    pub quick: bool,
    pub log: Vec<(Seat, Action)>,
}

impl GameRecord {
    fn replay(&self) -> Match {
        Match::replay(
            self.seed,
            RuleConfig::for_match(self.quick),
            self.first_master,
            &self.log,
        )
        .expect("a stored log only holds moves the engine accepted")
    }
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
pub struct Room {
    pub code: String,
    pub host: Seat,
    pub seats: Vec<SeatState>,
    pub game: Option<GameRecord>,
    /// The last messages, oldest first. They are deleted with the room.
    #[serde(default)]
    pub chat: Vec<ChatLine>,
    /// Last change, in ms.
    pub updated: u64,
    /// When the room may be deleted, in seconds since 1970 (DynamoDB TTL format).
    pub expires: u64,
}

/// Trims a name, drops control characters and keeps at most [`MAX_NAME`] characters.
pub fn clean_name(name: &str) -> Result<String, Failure> {
    let name: String = name
        .trim()
        .chars()
        .filter(|c| !c.is_control())
        .take(MAX_NAME)
        .collect();
    if name.trim().is_empty() {
        return fail(ErrorCode::BadRequest, "a name is needed");
    }
    Ok(name.trim().to_string())
}

/// A message on one line, at most [`MAX_TEXT`] characters: no control
/// characters, and none that turn the direction of the text around them.
pub fn clean_text(text: &str) -> String {
    let turns = |c: char| matches!(c, '\u{202A}'..='\u{202E}' | '\u{2066}'..='\u{2069}');
    let words: String = text
        .chars()
        .map(|c| if c.is_whitespace() { ' ' } else { c })
        .filter(|&c| !c.is_control() && !turns(c))
        .collect();
    let line = words.split_whitespace().collect::<Vec<_>>().join(" ");
    line.chars()
        .take(MAX_TEXT)
        .collect::<String>()
        .trim_end()
        .to_string()
}

/// Keeps a face code only if it looks like one. The browsers read it: the
/// server just makes sure nothing else travels in its place.
pub fn clean_face(face: &str) -> Option<String> {
    let fits = (1..=MAX_FACE).contains(&face.len());
    let plain = face
        .bytes()
        .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit());
    (fits && plain).then(|| face.to_string())
}

impl Room {
    /// A new room with its creator in seat 0, as host.
    pub fn create(
        code: String,
        name: &str,
        face: &str,
        conn: &ConnId,
        token: String,
        now: u64,
    ) -> Result<(Room, Effects), Failure> {
        let mut seats = vec![SeatState::Empty; NUM_PLAYERS];
        seats[0] = SeatState::Human(Human::new(clean_name(name)?, face, token.clone(), conn));
        let mut room = Room {
            code,
            host: 0,
            seats,
            game: None,
            chat: Vec::new(),
            updated: now,
            expires: 0,
        };
        room.touch(now);
        let mut fx = Effects::default();
        fx.bind.push((conn.clone(), 0));
        fx.send(
            conn,
            ServerMsg::Joined {
                room: room.code.clone(),
                seat: 0,
                token,
            },
        );
        room.announce(now, &mut fx);
        Ok((room, fx))
    }

    pub fn playing(&self) -> bool {
        self.game.is_some()
    }

    fn finished(&self) -> bool {
        self.game.as_ref().is_some_and(|g| g.replay().is_finished())
    }

    fn touch(&mut self, now: u64) {
        self.updated = now;
        self.expires = now / 1000 + ROOM_TTL_SECS;
    }

    fn human(&self, seat: Seat) -> Option<&Human> {
        match self.seats.get(seat) {
            Some(SeatState::Human(h)) => Some(h),
            _ => None,
        }
    }

    fn human_mut(&mut self, seat: Seat) -> Option<&mut Human> {
        match self.seats.get_mut(seat) {
            Some(SeatState::Human(h)) => Some(h),
            _ => None,
        }
    }

    /// Whether a bot plays this seat's turns.
    fn bot_plays(&self, seat: Seat) -> bool {
        match &self.seats[seat] {
            SeatState::Human(h) => h.standin,
            _ => true,
        }
    }

    /// The character of the bot at `seat`. The browsers give the seats without a
    /// player the rivals' faces in this same order; a stand-in has no character.
    fn temper(&self, seat: Seat) -> Temper {
        let rival = |s: Seat| self.human(s).is_none();
        if rival(seat) {
            Temper::of_rival((0..seat).filter(|&s| rival(s)).count())
        } else {
            Temper::Even
        }
    }

    /// The live connections, with their seats.
    fn conns(&self) -> Vec<(Seat, ConnId)> {
        (0..NUM_PLAYERS)
            .filter_map(|s| self.human(s).and_then(|h| h.conn.clone()).map(|c| (s, c)))
            .collect()
    }

    /// Players who have not left.
    fn members(&self) -> usize {
        (0..NUM_PLAYERS)
            .filter(|&s| self.human(s).is_some_and(|h| !h.left))
            .count()
    }

    /// Who sits where, as `seat` sees it.
    pub fn info(&self, seat: Seat, now: u64) -> RoomInfo {
        let seats = self
            .seats
            .iter()
            .map(|s| match s {
                SeatState::Empty => SeatInfo {
                    kind: SeatKind::Empty,
                    name: None,
                    face: None,
                    connected: false,
                    away_ms: None,
                    standin: false,
                },
                SeatState::Bot => SeatInfo {
                    kind: SeatKind::Bot,
                    name: None,
                    face: None,
                    connected: true,
                    away_ms: None,
                    standin: false,
                },
                SeatState::Human(h) => SeatInfo {
                    kind: SeatKind::Human,
                    name: Some(h.name.clone()),
                    face: h.face.clone(),
                    connected: h.conn.is_some(),
                    away_ms: h.away_since.map(|t| now.saturating_sub(t)),
                    standin: h.standin,
                },
            })
            .collect();
        RoomInfo {
            room: self.code.clone(),
            you: seat,
            host: self.host,
            seats,
            playing: self.playing(),
        }
    }

    /// Sends everyone the seating.
    fn announce(&self, now: u64, fx: &mut Effects) {
        for (seat, conn) in self.conns() {
            fx.send(&conn, ServerMsg::Room(self.info(seat, now)));
        }
    }

    /// A player's new face, shown to everyone at once.
    pub fn set_face(&mut self, seat: Seat, face: &str, now: u64) -> Effects {
        if let SeatState::Human(h) = &mut self.seats[seat] {
            h.face = clean_face(face);
        }
        self.touch(now);
        let mut fx = Effects::default();
        self.announce(now, &mut fx);
        fx
    }

    /// A player's gesture or line, passed to everyone else in the room.
    pub fn react(&mut self, seat: Seat, react: u8, now: u64) -> Result<Effects, Failure> {
        if react >= REACTIONS {
            return fail(ErrorCode::BadRequest, "no such reaction");
        }
        let mut fx = Effects::default();
        let SeatState::Human(h) = &mut self.seats[seat] else {
            return Ok(fx);
        };
        if h.left || now < h.reacted + REACT_GAP_MS {
            return Ok(fx);
        }
        h.reacted = now;
        for (to, conn) in self.conns() {
            if to != seat {
                fx.send(&conn, ServerMsg::React { seat, react });
            }
        }
        Ok(fx)
    }

    /// A player's message, for everyone in the room, themselves included.
    pub fn say(&mut self, seat: Seat, text: &str, now: u64) -> Result<Effects, Failure> {
        let text = clean_text(text);
        if text.is_empty() {
            return fail(ErrorCode::BadRequest, "an empty message");
        }
        let mut fx = Effects::default();
        let Some(h) = self.human(seat).filter(|h| !h.left) else {
            return Ok(fx);
        };
        let name = h.name.clone();
        let recent = self
            .chat
            .iter()
            .filter(|l| l.seat == seat && now < l.at + CHAT_WINDOW_MS)
            .count();
        if recent >= CHAT_BURST {
            return fail(ErrorCode::TooFast, "too many messages at once");
        }
        let line = ChatLine {
            seat,
            name,
            text,
            at: now,
        };
        self.chat.push(line.clone());
        let extra = self.chat.len().saturating_sub(CHAT_KEPT);
        self.chat.drain(..extra);
        self.touch(now);
        for (_, conn) in self.conns() {
            fx.send(&conn, ServerMsg::Say(line.clone()));
        }
        Ok(fx)
    }

    /// What was written so far, for somebody who has just taken a seat.
    fn send_chat(&self, conn: &ConnId, fx: &mut Effects) {
        fx.send(
            conn,
            ServerMsg::Chat {
                lines: self.chat.clone(),
            },
        );
    }

    pub fn join(
        &mut self,
        name: &str,
        face: &str,
        conn: &ConnId,
        token: String,
        now: u64,
    ) -> Result<Effects, Failure> {
        if self.playing() {
            return fail(ErrorCode::AlreadyStarted, "this match has already started");
        }
        let name = clean_name(name)?;
        let seat = (0..NUM_PLAYERS)
            .find(|&s| self.seats[s] == SeatState::Empty)
            .ok_or((ErrorCode::RoomFull, "this room is full".to_string()))?;
        self.seats[seat] = SeatState::Human(Human::new(name, face, token.clone(), conn));
        self.touch(now);
        let mut fx = Effects::default();
        fx.bind.push((conn.clone(), seat));
        fx.send(
            conn,
            ServerMsg::Joined {
                room: self.code.clone(),
                seat,
                token,
            },
        );
        self.announce(now, &mut fx);
        self.send_chat(conn, &mut fx);
        Ok(fx)
    }

    /// Takes a seat back with its token, from a new connection.
    pub fn rejoin(&mut self, token: &str, conn: &ConnId, now: u64) -> Result<Effects, Failure> {
        let seat = (0..NUM_PLAYERS)
            .find(|&s| {
                self.human(s)
                    .is_some_and(|h| !h.left && !token.is_empty() && h.token == token)
            })
            .ok_or((
                ErrorCode::BadToken,
                "that seat is no longer yours".to_string(),
            ))?;
        let mut fx = Effects::default();
        let h = self.human_mut(seat).expect("found above");
        // The same player in another tab: that tab steps aside.
        if let Some(old) = h.conn.replace(conn.clone()) {
            if &old != conn {
                fx.unbind.push(old.clone());
                fx.send(&old, ServerMsg::Left);
            }
        }
        h.away_since = None;
        h.standin = false;
        let token = h.token.clone();
        self.touch(now);
        fx.bind.push((conn.clone(), seat));
        fx.send(
            conn,
            ServerMsg::Joined {
                room: self.code.clone(),
                seat,
                token,
            },
        );
        self.announce(now, &mut fx);
        if let Some(game) = &self.game {
            let m = game.replay();
            fx.send(
                conn,
                ServerMsg::Resume {
                    state: state_for(&m, seat),
                },
            );
        }
        self.send_chat(conn, &mut fx);
        Ok(fx)
    }

    /// The host starts a match, or a rematch once one has finished.
    pub fn start(
        &mut self,
        by: Seat,
        seed: u64,
        quick: bool,
        bots: &Bots,
        now: u64,
    ) -> Result<Effects, Failure> {
        if by != self.host {
            return fail(ErrorCode::NotHost, "only the host can start");
        }
        if self.playing() && !self.finished() {
            return fail(ErrorCode::AlreadyStarted, "the match is still being played");
        }
        for seat in &mut self.seats {
            let gone = matches!(seat, SeatState::Human(h) if h.left);
            if *seat == SeatState::Empty || gone {
                *seat = SeatState::Bot;
            }
        }
        let draw = draw_for_master(seed);
        let game = GameRecord {
            seed,
            first_master: draw.master,
            quick,
            log: Vec::new(),
        };
        let mut m = game.replay();
        self.game = Some(game);
        self.touch(now);
        let mut fx = Effects::default();
        self.announce(now, &mut fx);
        for (seat, conn) in self.conns() {
            fx.send(
                &conn,
                ServerMsg::Started {
                    draw: draw.clone(),
                    state: state_for(&m, seat),
                },
            );
        }
        self.run_bots(&mut m, bots, &mut fx);
        Ok(fx)
    }

    pub fn act(
        &mut self,
        seat: Seat,
        action: Action,
        bots: &Bots,
        now: u64,
    ) -> Result<Effects, Failure> {
        let mut m = self.live_match()?;
        if m.current_player() != Some(seat) || self.bot_plays(seat) {
            return fail(ErrorCode::NotYourTurn, "it is not your turn");
        }
        let events = m
            .apply(seat, action)
            .map_err(|e| (ErrorCode::Illegal, e.to_string()))?;
        self.log(seat, action);
        self.touch(now);
        let mut fx = Effects::default();
        self.broadcast_step(&m, seat, action, events, &mut fx);
        self.run_bots(&mut m, bots, &mut fx);
        Ok(fx)
    }

    pub fn hint(&self, seat: Seat, conn: &ConnId) -> Result<Effects, Failure> {
        let m = self.live_match()?;
        if m.current_player() != Some(seat) {
            return fail(ErrorCode::NotYourTurn, "it is not your turn");
        }
        let seed = self.game.as_ref().map_or(0, |g| g.seed ^ 0x00AD_715E);
        let action = HeuristicBot::new(seed).choose(&m.view(seat));
        let mut fx = Effects::default();
        fx.send(conn, ServerMsg::Hint { action });
        Ok(fx)
    }

    pub fn history(&self, conn: &ConnId) -> Result<Effects, Failure> {
        let game = self
            .game
            .as_ref()
            .ok_or((ErrorCode::NotPlaying, "no match yet".to_string()))?;
        let mut fx = Effects::default();
        fx.send(
            conn,
            ServerMsg::History {
                deals: game.replay().history().to_vec(),
            },
        );
        Ok(fx)
    }

    /// A player hands an absent player's seat to a bot. Before the match, the
    /// seat is freed instead.
    pub fn takeover(
        &mut self,
        by: Seat,
        seat: Seat,
        bots: &Bots,
        now: u64,
    ) -> Result<Effects, Failure> {
        if by == seat || seat >= NUM_PLAYERS {
            return fail(ErrorCode::BadRequest, "pick another player's seat");
        }
        let away = self
            .human(seat)
            .filter(|h| h.conn.is_none() && !h.standin)
            .and_then(|h| h.away_since)
            .ok_or((ErrorCode::BadRequest, "that player is here".to_string()))?;
        if now.saturating_sub(away) < TAKEOVER_AFTER_MS {
            return fail(ErrorCode::TooSoon, "give them a little longer to come back");
        }
        let mut fx = Effects::default();
        if self.playing() {
            self.human_mut(seat).expect("checked above").standin = true;
        } else {
            self.seats[seat] = SeatState::Empty;
            self.fix_host();
        }
        self.touch(now);
        self.announce(now, &mut fx);
        if let Ok(mut m) = self.live_match() {
            self.run_bots(&mut m, bots, &mut fx);
        }
        Ok(fx)
    }

    /// A player leaves for good. Before the match the seat is freed; during it a
    /// bot finishes their game.
    pub fn leave(&mut self, seat: Seat, bots: &Bots, now: u64) -> Effects {
        let mut fx = Effects::default();
        let Some(h) = self.human_mut(seat) else {
            return fx;
        };
        if let Some(conn) = h.conn.take() {
            fx.unbind.push(conn.clone());
            fx.send(&conn, ServerMsg::Left);
        }
        if self.playing() {
            let h = self.human_mut(seat).expect("checked above");
            h.left = true;
            h.standin = true;
            h.token.clear();
            h.away_since = None;
        } else {
            self.seats[seat] = SeatState::Empty;
        }
        self.after_departure(bots, now, fx)
    }

    /// The connection dropped. The seat waits for its player to come back.
    pub fn disconnect(&mut self, conn: &ConnId, now: u64) -> Effects {
        let mut fx = Effects::default();
        let Some(seat) = (0..NUM_PLAYERS)
            .find(|&s| self.human(s).is_some_and(|h| h.conn.as_ref() == Some(conn)))
        else {
            return fx;
        };
        let h = self.human_mut(seat).expect("found above");
        h.conn = None;
        h.away_since = Some(now);
        fx.unbind.push(conn.clone());
        self.touch(now);
        self.announce(now, &mut fx);
        fx
    }

    fn after_departure(&mut self, bots: &Bots, now: u64, mut fx: Effects) -> Effects {
        if self.members() == 0 {
            fx.delete = true;
            return fx;
        }
        self.fix_host();
        self.touch(now);
        self.announce(now, &mut fx);
        if let Ok(mut m) = self.live_match() {
            self.run_bots(&mut m, bots, &mut fx);
        }
        fx
    }

    /// The host is a player who has not left: the lowest such seat.
    fn fix_host(&mut self) {
        if self.human(self.host).is_some_and(|h| !h.left) {
            return;
        }
        if let Some(seat) = (0..NUM_PLAYERS).find(|&s| self.human(s).is_some_and(|h| !h.left)) {
            self.host = seat;
        }
    }

    /// The match, if one is being played and is not over.
    fn live_match(&self) -> Result<Match, Failure> {
        let game = self.game.as_ref().ok_or((
            ErrorCode::NotPlaying,
            "the match has not started".to_string(),
        ))?;
        let m = game.replay();
        if m.is_finished() {
            return fail(ErrorCode::NotPlaying, "the match is over");
        }
        Ok(m)
    }

    fn log(&mut self, seat: Seat, action: Action) {
        self.game
            .as_mut()
            .expect("a match is being played")
            .log
            .push((seat, action));
    }

    /// Plays every bot turn up to the next human's turn. The browsers pace the
    /// animations themselves, so nothing waits here.
    fn run_bots(&mut self, m: &mut Match, bots: &Bots, fx: &mut Effects) {
        while let Some(seat) = m.current_player() {
            if !self.bot_plays(seat) {
                break;
            }
            let game = self.game.as_ref().expect("a match is being played");
            let seed = game.seed.wrapping_mul(0x9E37_79B9_7F4A_7C15)
                ^ ((game.log.len() as u64) << 2 | seat as u64);
            let action = bots.make(self.temper(seat), seed).choose(&m.view(seat));
            let events = m.apply(seat, action).expect("bots only choose legal moves");
            self.log(seat, action);
            self.broadcast_step(m, seat, action, events, fx);
        }
    }

    fn broadcast_step(
        &self,
        m: &Match,
        seat: Seat,
        action: Action,
        events: Vec<lagrande_core::Event>,
        fx: &mut Effects,
    ) {
        for (to, conn) in self.conns() {
            fx.send(
                &conn,
                ServerMsg::Step {
                    seat,
                    action,
                    events: events.clone(),
                    state: state_for(m, to),
                },
            );
        }
    }
}

impl Human {
    fn new(name: String, face: &str, token: String, conn: &ConnId) -> Human {
        Human {
            name,
            face: clean_face(face),
            token,
            conn: Some(conn.clone()),
            away_since: None,
            standin: false,
            left: false,
            reacted: 0,
        }
    }
}

/// What `seat` may see: its own hand, and of the collected cards only the last trick.
pub fn state_for(m: &Match, seat: Seat) -> GameState {
    GameState {
        view: m.view(seat).at_the_table(),
        current_player: m.current_player(),
        finished: m.is_finished(),
    }
}
