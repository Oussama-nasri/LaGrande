//! Turns one incoming message into stored changes and outgoing messages.
//!
//! The steps are the same everywhere: find the sender's room, load it, let
//! [`Room`] change it, save it only if nobody else saved it meanwhile, then
//! send. Two players acting at the same moment cannot overwrite each other: the
//! second save fails its version check and that message runs again on the
//! fresh room. DynamoDB does the check with a condition expression; the
//! in-memory store here behaves the same, so the tests cover the retry.

use std::collections::HashMap;
use std::future::Future;

use rand::Rng;

use crate::protocol::{ClientMsg, ErrorCode, ServerMsg};
use crate::room::{Bots, ConnId, Effects, Failure, Out, Room};
use lagrande_core::Seat;

/// A stored room and the version it was read at.
pub type Versioned = (Room, u64);

/// Why a store call failed.
#[derive(Debug)]
pub enum StoreError {
    /// Another writer saved the room first: run the message again.
    Conflict,
    /// The database could not be reached or refused the call.
    Unavailable(String),
}

pub type StoreResult<T> = Result<T, StoreError>;

/// Where rooms and connection bindings live: memory locally, DynamoDB on AWS.
///
/// The calls are async because DynamoDB's are. Their futures must be `Send`
/// so a multi-threaded runtime (Lambda's tokio) can move them between threads.
pub trait Store: Send {
    fn load(&mut self, code: &str) -> impl Future<Output = StoreResult<Option<Versioned>>> + Send;
    /// Saves `room` if its stored version is still `expected` (`None`: it must
    /// not exist yet). Returns the new version.
    fn save(
        &mut self,
        room: &Room,
        expected: Option<u64>,
    ) -> impl Future<Output = StoreResult<u64>> + Send;
    fn delete(&mut self, code: &str) -> impl Future<Output = StoreResult<()>> + Send;
    /// The room and seat a connection belongs to.
    fn binding(
        &mut self,
        conn: &str,
    ) -> impl Future<Output = StoreResult<Option<(String, Seat)>>> + Send;
    fn bind(
        &mut self,
        conn: &str,
        code: &str,
        seat: Seat,
    ) -> impl Future<Output = StoreResult<()>> + Send;
    fn unbind(&mut self, conn: &str) -> impl Future<Output = StoreResult<()>> + Send;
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

fn reply(conn: &ConnId, code: ErrorCode, message: impl Into<String>) -> Vec<Out> {
    vec![Out {
        to: conn.clone(),
        msg: ServerMsg::error(code, message),
    }]
}

/// What the player sees when the database fails: try again shortly.
fn trouble(conn: &ConnId, e: StoreError) -> Vec<Out> {
    let detail = match e {
        StoreError::Conflict => "the room is busy".to_string(),
        StoreError::Unavailable(why) => why,
    };
    reply(
        conn,
        ErrorCode::Busy,
        format!("server trouble, try again ({detail})"),
    )
}

/// Handles one message from `conn`. Returns what to send, to whom.
pub async fn handle<S: Store, R: Rng + Send>(
    store: &mut S,
    bots: &Bots,
    conn: &ConnId,
    text: &str,
    now: u64,
    rng: &mut R,
) -> Vec<Out> {
    let msg = match serde_json::from_str::<ClientMsg>(text) {
        Ok(msg) => msg,
        Err(e) => return reply(conn, ErrorCode::BadRequest, format!("bad message: {e}")),
    };
    match route(store, bots, conn, msg, now, rng).await {
        Ok(out) => out,
        Err(e) => trouble(conn, e),
    }
}

async fn route<S: Store, R: Rng + Send>(
    store: &mut S,
    bots: &Bots,
    conn: &ConnId,
    msg: ClientMsg,
    now: u64,
    rng: &mut R,
) -> StoreResult<Vec<Out>> {
    Ok(match msg {
        ClientMsg::Ping => vec![Out {
            to: conn.clone(),
            msg: ServerMsg::Pong,
        }],
        ClientMsg::Create { name, face } => {
            let mut out = leave_current(store, bots, conn, now).await?;
            for _ in 0..ATTEMPTS {
                let code = room_code(rng);
                let token = seat_token(rng);
                let (room, fx) = match Room::create(code, &name, &face, conn, token, now) {
                    Ok(made) => made,
                    Err((code, message)) => return Ok(reply(conn, code, message)),
                };
                // A code already in use fails the save: draw another.
                match store.save(&room, None).await {
                    Ok(_) => {
                        out.extend(apply(store, &room.code, fx).await?);
                        return Ok(out);
                    }
                    Err(StoreError::Conflict) => continue,
                    Err(e) => return Err(e),
                }
            }
            out.extend(reply(
                conn,
                ErrorCode::Busy,
                "could not open a room, try again",
            ));
            out
        }
        ClientMsg::Join { room, name, face } => {
            let mut out = leave_current(store, bots, conn, now).await?;
            let token = seat_token(rng);
            out.extend(
                update(store, &normalize_code(&room), conn, |r| {
                    r.join(&name, &face, conn, token.clone(), now)
                })
                .await?,
            );
            out
        }
        ClientMsg::Rejoin { room, token } => {
            let code = normalize_code(&room);
            let mut out = Vec::new();
            if store.binding(conn).await?.is_some_and(|(c, _)| c != code) {
                out = leave_current(store, bots, conn, now).await?;
            }
            out.extend(update(store, &code, conn, |r| r.rejoin(&token, conn, now)).await?);
            out
        }
        other => {
            let Some((code, seat)) = store.binding(conn).await? else {
                return Ok(reply(conn, ErrorCode::NotInRoom, "join a room first"));
            };
            let seed = rng.gen::<u32>() as u64;
            update(store, &code, conn, |r| match &other {
                ClientMsg::Start { quick } => r.start(seat, seed, *quick, bots, now),
                ClientMsg::Act { action } => r.act(seat, *action, bots, now),
                ClientMsg::Hint => r.hint(seat, conn),
                ClientMsg::History => r.history(conn),
                ClientMsg::Takeover { seat: target } => r.takeover(seat, *target, bots, now),
                ClientMsg::Face { face } => Ok(r.set_face(seat, face, now)),
                ClientMsg::React { react } => r.react(seat, *react, now),
                ClientMsg::Say { text } => r.say(seat, text, now),
                ClientMsg::Leave => Ok(r.leave(seat, bots, now)),
                _ => unreachable!("handled above"),
            })
            .await?
        }
    })
}

/// The transport lost `conn` (a closed tab, a dropped network, a timeout).
pub async fn disconnected<S: Store>(store: &mut S, conn: &ConnId, now: u64) -> Vec<Out> {
    let result: StoreResult<Vec<Out>> = async {
        let Some((code, _)) = store.binding(conn).await? else {
            return Ok(Vec::new());
        };
        let out = update(store, &code, conn, |r| Ok(r.disconnect(conn, now))).await?;
        store.unbind(conn).await?;
        Ok(out)
    }
    .await;
    // Nobody is told about errors here: the connection is gone.
    result
        .unwrap_or_default()
        .into_iter()
        .filter(|o| &o.to != conn)
        .collect()
}

/// A connection that opens or joins another room leaves the one it was in.
/// Returns what the others in that room are told.
async fn leave_current<S: Store>(
    store: &mut S,
    bots: &Bots,
    conn: &ConnId,
    now: u64,
) -> StoreResult<Vec<Out>> {
    let Some((code, seat)) = store.binding(conn).await? else {
        return Ok(Vec::new());
    };
    let out = update(store, &code, conn, |r| Ok(r.leave(seat, bots, now))).await?;
    store.unbind(conn).await?;
    Ok(out.into_iter().filter(|o| &o.to != conn).collect())
}

/// Loads a room, changes it, and saves it, again on a fresh copy if another
/// writer got there first. A refusal from the room becomes an error message
/// for the sender; only database failures are `Err`.
async fn update<S: Store>(
    store: &mut S,
    code: &str,
    conn: &ConnId,
    mut change: impl FnMut(&mut Room) -> Result<Effects, Failure> + Send,
) -> StoreResult<Vec<Out>> {
    for _ in 0..ATTEMPTS {
        let Some((mut room, version)) = store.load(code).await? else {
            return Ok(reply(
                conn,
                ErrorCode::NoRoom,
                format!("there is no room {code}"),
            ));
        };
        let fx = match change(&mut room) {
            Ok(fx) => fx,
            Err((code, message)) => return Ok(reply(conn, code, message)),
        };
        if fx.delete {
            store.delete(code).await?;
            return apply(store, code, fx).await;
        }
        match store.save(&room, Some(version)).await {
            Ok(_) => return apply(store, code, fx).await,
            Err(StoreError::Conflict) => continue,
            Err(e) => return Err(e),
        }
    }
    Ok(reply(conn, ErrorCode::Busy, "the room is busy, try again"))
}

async fn apply<S: Store>(store: &mut S, code: &str, fx: Effects) -> StoreResult<Vec<Out>> {
    for conn in &fx.unbind {
        store.unbind(conn).await?;
    }
    for (conn, seat) in &fx.bind {
        store.bind(conn, code, *seat).await?;
    }
    Ok(fx.out)
}

/// Rooms and bindings in memory, for the local server and the tests.
#[derive(Default)]
pub struct MemoryStore {
    rooms: HashMap<String, Versioned>,
    bindings: HashMap<String, (String, Seat)>,
    /// Tests set this to make the next saves fail, as if another writer won.
    pub conflicts: usize,
    /// Tests set this to make every call fail, as if the database were down.
    pub outage: bool,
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
    async fn load(&mut self, code: &str) -> StoreResult<Option<Versioned>> {
        if self.outage {
            return Err(StoreError::Unavailable("database down".into()));
        }
        Ok(self.rooms.get(code).cloned())
    }

    async fn save(&mut self, room: &Room, expected: Option<u64>) -> StoreResult<u64> {
        if self.conflicts > 0 && expected.is_some() {
            self.conflicts -= 1;
            return Err(StoreError::Conflict);
        }
        let current = self.rooms.get(&room.code).map(|(_, v)| *v);
        if current != expected {
            return Err(StoreError::Conflict);
        }
        let version = current.map_or(1, |v| v + 1);
        self.rooms
            .insert(room.code.clone(), (room.clone(), version));
        Ok(version)
    }

    async fn delete(&mut self, code: &str) -> StoreResult<()> {
        self.rooms.remove(code);
        self.bindings.retain(|_, (c, _)| c != code);
        Ok(())
    }

    async fn binding(&mut self, conn: &str) -> StoreResult<Option<(String, Seat)>> {
        if self.outage {
            return Err(StoreError::Unavailable("database down".into()));
        }
        Ok(self.bindings.get(conn).cloned())
    }

    async fn bind(&mut self, conn: &str, code: &str, seat: Seat) -> StoreResult<()> {
        self.bindings
            .insert(conn.to_string(), (code.to_string(), seat));
        Ok(())
    }

    async fn unbind(&mut self, conn: &str) -> StoreResult<()> {
        self.bindings.remove(conn);
        Ok(())
    }
}
