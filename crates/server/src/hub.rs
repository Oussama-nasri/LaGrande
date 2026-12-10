//! Turns one incoming message into stored changes and outgoing messages.
//!
//! The steps are the same everywhere: find the sender's room, load it, let
//! [`Room`] change it, save it only if nobody else saved it meanwhile, then
//! send. Two players acting at the same moment cannot overwrite each other: the
//! second save fails its version check and that message runs again on the
//! fresh room. DynamoDB does the check with a condition expression; the
//! in-memory store here behaves the same, so the tests cover the retry.

use std::collections::HashMap;

use rand::Rng;

use crate::protocol::{ClientMsg, ErrorCode, ServerMsg};
use crate::room::{Bots, ConnId, Effects, Failure, Out, Room};
use lagrande_core::Seat;

/// A stored room and the version it was read at.
pub type Versioned = (Room, u64);

/// Another writer saved the room first.
#[derive(Debug)]
pub struct Conflict;

/// Where rooms and connection bindings live: memory locally, DynamoDB on AWS.
pub trait Store {
    fn load(&mut self, code: &str) -> Option<Versioned>;
    /// Saves `room` if its stored version is still `expected` (`None`: it must
    /// not exist yet). Returns the new version.
    fn save(&mut self, room: &Room, expected: Option<u64>) -> Result<u64, Conflict>;
    fn delete(&mut self, code: &str);
    /// The room and seat a connection belongs to.
    fn binding(&mut self, conn: &str) -> Option<(String, Seat)>;
    fn bind(&mut self, conn: &str, code: &str, seat: Seat);
    fn unbind(&mut self, conn: &str);
}

/// Letters that cannot be mistaken for each other when read aloud or typed (no 0/O, 1/I/L).
const CODE_ALPHABET: &[u8] = b"ABCDEFGHJKMNPQRSTUVWXYZ23456789";
pub const CODE_LEN: usize = 5;

pub fn room_code(rng: &mut impl Rng) -> String {
    (0..CODE_LEN)
        .map(|_| CODE_ALPHABET[rng.gen_range(0..CODE_ALPHABET.len())] as char)
        .collect()
}

/// 128 random bits as hex.
pub fn seat_token(rng: &mut impl Rng) -> String {
    format!("{:032x}", rng.gen::<u128>())
}

/// Room codes are typed by people: accept lower case and stray spaces.
pub fn normalize_code(code: &str) -> String {
    code.chars()
        .filter(|c| !c.is_whitespace() && *c != '-')
        .map(|c| c.to_ascii_uppercase())
        .collect()
}

const ATTEMPTS: usize = 4;

/// Handles one message from `conn`. Returns what to send, to whom.
pub fn handle(
    store: &mut impl Store,
    bots: &Bots,
    conn: &ConnId,
    text: &str,
    now: u64,
    rng: &mut impl Rng,
) -> Vec<Out> {
    let reply = |code, message: &str| {
        vec![Out {
            to: conn.clone(),
            msg: ServerMsg::error(code, message),
        }]
    };
    let msg = match serde_json::from_str::<ClientMsg>(text) {
        Ok(msg) => msg,
        Err(e) => return reply(ErrorCode::BadRequest, &format!("bad message: {e}")),
    };
    match msg {
        ClientMsg::Ping => vec![Out {
            to: conn.clone(),
            msg: ServerMsg::Pong,
        }],
        ClientMsg::Create { name } => {
            let mut out = leave_current(store, bots, conn, now);
            for _ in 0..ATTEMPTS {
                let code = room_code(rng);
                let (room, fx) = match Room::create(code, &name, conn, seat_token(rng), now) {
                    Ok(made) => made,
                    Err((code, message)) => return reply(code, &message),
                };
                // A code already in use fails the save: draw another.
                if store.save(&room, None).is_ok() {
                    out.extend(apply(store, &room.code, fx));
                    return out;
                }
            }
            out.extend(reply(ErrorCode::Busy, "could not open a room, try again"));
            out
        }
        ClientMsg::Join { room, name } => {
            let mut out = leave_current(store, bots, conn, now);
            let token = seat_token(rng);
            out.extend(update(store, &normalize_code(&room), conn, |r| {
                r.join(&name, conn, token.clone(), now)
            }));
            out
        }
        ClientMsg::Rejoin { room, token } => {
            let code = normalize_code(&room);
            let mut out = Vec::new();
            if store.binding(conn).is_some_and(|(c, _)| c != code) {
                out = leave_current(store, bots, conn, now);
            }
            out.extend(update(store, &code, conn, |r| r.rejoin(&token, conn, now)));
            out
        }
        other => {
            let Some((code, seat)) = store.binding(conn) else {
                return reply(ErrorCode::NotInRoom, "join a room first");
            };
            let seed = rng.gen::<u32>() as u64;
            update(store, &code, conn, |r| match &other {
                ClientMsg::Start => r.start(seat, seed, bots, now),
                ClientMsg::Act { action } => r.act(seat, *action, bots, now),
                ClientMsg::Hint => r.hint(seat, conn),
                ClientMsg::History => r.history(conn),
                ClientMsg::Takeover { seat: target } => r.takeover(seat, *target, bots, now),
                ClientMsg::Leave => Ok(r.leave(seat, bots, now)),
                _ => unreachable!("handled above"),
            })
        }
    }
}

/// The transport lost `conn` (a closed tab, a dropped network, a timeout).
pub fn disconnected(store: &mut impl Store, conn: &ConnId, now: u64) -> Vec<Out> {
    let Some((code, _)) = store.binding(conn) else {
        return Vec::new();
    };
    let out = update(store, &code, conn, |r| Ok(r.disconnect(conn, now)));
    store.unbind(conn);
    // Nobody is told about errors here: the connection is gone.
    out.into_iter().filter(|o| &o.to != conn).collect()
}

/// A connection that opens or joins another room leaves the one it was in.
/// Returns what the others in that room are told.
fn leave_current(store: &mut impl Store, bots: &Bots, conn: &ConnId, now: u64) -> Vec<Out> {
    let Some((code, seat)) = store.binding(conn) else {
        return Vec::new();
    };
    let out = update(store, &code, conn, |r| Ok(r.leave(seat, bots, now)));
    store.unbind(conn);
    out.into_iter().filter(|o| &o.to != conn).collect()
}

/// Loads a room, changes it, and saves it, again on a fresh copy if another
/// writer got there first.
fn update(
    store: &mut impl Store,
    code: &str,
    conn: &ConnId,
    mut change: impl FnMut(&mut Room) -> Result<Effects, Failure>,
) -> Vec<Out> {
    let error = |code, message: String| {
        vec![Out {
            to: conn.clone(),
            msg: ServerMsg::Error { code, message },
        }]
    };
    for _ in 0..ATTEMPTS {
        let Some((mut room, version)) = store.load(code) else {
            return error(ErrorCode::NoRoom, format!("there is no room {code}"));
        };
        let fx = match change(&mut room) {
            Ok(fx) => fx,
            Err((code, message)) => return error(code, message),
        };
        if fx.delete {
            store.delete(code);
            return apply(store, code, fx);
        }
        if store.save(&room, Some(version)).is_ok() {
            return apply(store, code, fx);
        }
    }
    error(ErrorCode::Busy, "the room is busy, try again".into())
}

fn apply(store: &mut impl Store, code: &str, fx: Effects) -> Vec<Out> {
    for conn in &fx.unbind {
        store.unbind(conn);
    }
    for (conn, seat) in &fx.bind {
        store.bind(conn, code, *seat);
    }
    fx.out
}

/// Rooms and bindings in memory, for the local server and the tests.
#[derive(Default)]
pub struct MemoryStore {
    rooms: HashMap<String, Versioned>,
    bindings: HashMap<String, (String, Seat)>,
    /// Tests set this to make the next saves fail, as if another writer won.
    pub conflicts: usize,
}

impl MemoryStore {
    /// Drops rooms whose time is up, as DynamoDB's TTL does.
    pub fn expire(&mut self, now: u64) {
        let now_secs = now / 1000;
        self.rooms.retain(|_, (room, _)| room.expires > now_secs);
        let rooms = &self.rooms;
        self.bindings
            .retain(|_, (code, _)| rooms.contains_key(code));
    }

    pub fn rooms(&self) -> usize {
        self.rooms.len()
    }
}

impl Store for MemoryStore {
    fn load(&mut self, code: &str) -> Option<Versioned> {
        self.rooms.get(code).cloned()
    }

    fn save(&mut self, room: &Room, expected: Option<u64>) -> Result<u64, Conflict> {
        if self.conflicts > 0 && expected.is_some() {
            self.conflicts -= 1;
            return Err(Conflict);
        }
        let current = self.rooms.get(&room.code).map(|(_, v)| *v);
        if current != expected {
            return Err(Conflict);
        }
        let version = current.map_or(1, |v| v + 1);
        self.rooms
            .insert(room.code.clone(), (room.clone(), version));
        Ok(version)
    }

    fn delete(&mut self, code: &str) {
        self.rooms.remove(code);
        self.bindings.retain(|_, (c, _)| c != code);
    }

    fn binding(&mut self, conn: &str) -> Option<(String, Seat)> {
        self.bindings.get(conn).cloned()
    }

    fn bind(&mut self, conn: &str, code: &str, seat: Seat) {
        self.bindings
            .insert(conn.to_string(), (code.to_string(), seat));
    }

    fn unbind(&mut self, conn: &str) {
        self.bindings.remove(conn);
    }
}
