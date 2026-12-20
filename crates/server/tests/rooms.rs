//! Rooms driven through the same entry point the servers use: JSON in,
//! messages out, over the in-memory store.

use std::collections::HashMap;

use lagrande_server::hub::{disconnected, handle, MemoryStore};
use lagrande_server::protocol::{ErrorCode, GameState, SeatKind, ServerMsg};
use lagrande_server::room::{Bots, TAKEOVER_AFTER_MS};
use rand::rngs::StdRng;
use rand::SeedableRng;
use serde_json::json;

struct Harness {
    store: MemoryStore,
    bots: Bots,
    rng: StdRng,
    now: u64,
    inbox: HashMap<String, Vec<ServerMsg>>,
}

impl Harness {
    fn new() -> Harness {
        Harness {
            store: MemoryStore::default(),
            bots: Bots::new(None),
            rng: StdRng::seed_from_u64(1),
            now: 1_000_000,
            inbox: HashMap::new(),
        }
    }

    /// Sends a message and returns what `conn` itself got back.
    fn send(&mut self, conn: &str, msg: serde_json::Value) -> Vec<ServerMsg> {
        let out = pollster::block_on(handle(
            &mut self.store,
            &self.bots,
            &conn.to_string(),
            &msg.to_string(),
            self.now,
            &mut self.rng,
        ));
        let mut mine = Vec::new();
        for o in out {
            if o.to == conn {
                mine.push(o.msg.clone());
            }
            self.inbox.entry(o.to).or_default().push(o.msg);
        }
        mine
    }

    fn drop_conn(&mut self, conn: &str) {
        for o in pollster::block_on(disconnected(&mut self.store, &conn.to_string(), self.now)) {
            self.inbox.entry(o.to).or_default().push(o.msg);
        }
    }

    fn take(&mut self, conn: &str) -> Vec<ServerMsg> {
        self.inbox.remove(conn).unwrap_or_default()
    }

    /// Creates a room for `conn` and returns its code and the seat token.
    fn create(&mut self, conn: &str, name: &str) -> (String, String) {
        let got = self.send(conn, json!({ "type": "create", "name": name }));
        match &got[0] {
            ServerMsg::Joined {
                room,
                seat: 0,
                token,
            } => (room.clone(), token.clone()),
            other => panic!("expected joined, got {other:?}"),
        }
    }
}

fn error_code(msgs: &[ServerMsg]) -> Option<ErrorCode> {
    msgs.iter().find_map(|m| match m {
        ServerMsg::Error { code, .. } => Some(*code),
        _ => None,
    })
}

fn last_state(msgs: &[ServerMsg]) -> Option<GameState> {
    msgs.iter().rev().find_map(|m| match m {
        ServerMsg::Started { state, .. }
        | ServerMsg::Step { state, .. }
        | ServerMsg::Resume { state } => Some(state.clone()),
        _ => None,
    })
}

#[test]
fn two_friends_and_two_bots_play_a_whole_match() {
    let mut h = Harness::new();
    let (code, _) = h.create("a", "Amira");
    // Codes are typed by people: lower case works.
    let got = h.send(
        "b",
        json!({ "type": "join", "room": code.to_lowercase(), "name": "  Bruno  " }),
    );
    assert!(
        matches!(got[0], ServerMsg::Joined { seat: 1, .. }),
        "{got:?}"
    );
    let seating = h.take("a");
    let ServerMsg::Room(info) = seating.last().unwrap() else {
        panic!("{seating:?}")
    };
    assert_eq!(info.seats[1].name.as_deref(), Some("Bruno"));
    assert_eq!(info.seats[2].kind, SeatKind::Empty);

    // Only the host starts.
    assert_eq!(
        error_code(&h.send("b", json!({ "type": "start" }))),
        Some(ErrorCode::NotHost)
    );
    h.take("b");
    h.send("a", json!({ "type": "start" }));

    let mut seen = 0;
    let mut states: HashMap<&str, GameState> = HashMap::new();
    loop {
        for (conn, seat) in [("a", 0), ("b", 1)] {
            let msgs = h.take(conn);
            for m in &msgs {
                if let ServerMsg::Room(info) = m {
                    assert!(info.playing);
                    assert_eq!(info.seats[3].kind, SeatKind::Bot, "empty seats get bots");
                }
                if let ServerMsg::Started { state, .. } | ServerMsg::Step { state, .. } = m {
                    // Each player only ever sees from their own seat.
                    assert_eq!(state.view.seat, seat);
                    seen += 1;
                }
            }
            if let Some(s) = last_state(&msgs) {
                states.insert(conn, s);
            }
        }
        let a = &states["a"];
        if a.finished {
            break;
        }
        let turn = a.current_player.expect("someone plays");
        let conn = ["a", "b"][turn];
        let action = states[conn].view.legal[0];
        let got = h.send(conn, json!({ "type": "act", "action": action }));
        assert_eq!(error_code(&got), None, "{got:?}");
    }
    assert!(seen > 400, "both players saw every step ({seen})");
    assert!(states["b"].finished);

    let got = h.send("b", json!({ "type": "history" }));
    let ServerMsg::History { deals } = &got[0] else {
        panic!("{got:?}")
    };
    assert_eq!(deals.len(), 32);

    // A rematch once the match is over.
    h.send("a", json!({ "type": "start" }));
    assert!(h
        .take("b")
        .iter()
        .any(|m| matches!(m, ServerMsg::Started { .. })));
}

#[test]
fn joining_fails_politely() {
    let mut h = Harness::new();
    assert_eq!(
        error_code(&h.send("x", json!({ "type": "join", "room": "NOPE1", "name": "X" }))),
        Some(ErrorCode::NoRoom)
    );
    assert_eq!(
        error_code(&h.send("x", json!({ "type": "create", "name": "   " }))),
        Some(ErrorCode::BadRequest)
    );
    assert_eq!(
        error_code(&h.send("x", json!({ "type": "act" }))),
        Some(ErrorCode::BadRequest)
    );
    assert_eq!(
        error_code(&h.send("x", json!({ "type": "start" }))),
        Some(ErrorCode::NotInRoom)
    );

    let (code, _) = h.create("a", "A");
    for c in ["b", "c", "d"] {
        assert_eq!(
            error_code(&h.send(c, json!({ "type": "join", "room": code, "name": c }))),
            None
        );
    }
    assert_eq!(
        error_code(&h.send("e", json!({ "type": "join", "room": code, "name": "E" }))),
        Some(ErrorCode::RoomFull)
    );

    let (code2, _) = h.create("f", "F");
    h.send("f", json!({ "type": "start" }));
    assert_eq!(
        error_code(&h.send("g", json!({ "type": "join", "room": code2, "name": "G" }))),
        Some(ErrorCode::AlreadyStarted)
    );

    // Long names are cut.
    let (code3, _) = h.create("h", "H");
    h.send(
        "i",
        json!({ "type": "join", "room": code3, "name": "A very long name indeed" }),
    );
    let ServerMsg::Room(info) = h
        .take("i")
        .into_iter()
        .rev()
        .find(|m| matches!(m, ServerMsg::Room(_)))
        .unwrap()
    else {
        unreachable!()
    };
    assert_eq!(info.seats[1].name.as_deref(), Some("A very long na"));
}

#[test]
fn an_absent_player_gets_a_bot_and_their_seat_back() {
    let mut h = Harness::new();
    let (code, _) = h.create("a", "A");
    let got = h.send("b", json!({ "type": "join", "room": code, "name": "B" }));
    let ServerMsg::Joined { token, .. } = &got[0] else {
        panic!()
    };
    let token = token.clone();
    h.send("a", json!({ "type": "start" }));
    let mut a_state = last_state(&h.take("a")).unwrap();
    h.take("b");

    h.drop_conn("b");
    let ServerMsg::Room(info) = h.take("a").pop().unwrap() else {
        panic!()
    };
    assert!(!info.seats[1].connected);
    assert_eq!(info.seats[1].away_ms, Some(0));

    assert_eq!(
        error_code(&h.send("a", json!({ "type": "takeover", "seat": 1 }))),
        Some(ErrorCode::TooSoon)
    );
    h.now += TAKEOVER_AFTER_MS;
    assert_eq!(
        error_code(&h.send("a", json!({ "type": "takeover", "seat": 1 }))),
        None
    );

    // Play on: B's turns are the bot's now, so A is the only one asked to move.
    let mut b_state: Option<lagrande_server::protocol::GameState> = None;
    loop {
        if let Some(s) = last_state(&h.take("a")) {
            a_state = s;
        }
        if let Some(s) = last_state(&h.take("b2")) {
            b_state = Some(s);
        }
        if a_state.finished {
            break;
        }
        if b_state.is_none() && a_state.view.deals_played == 3 {
            // B reloads the page: the seat is theirs again, with the match as it stands.
            let got = h.send(
                "b2",
                json!({ "type": "rejoin", "room": code, "token": token }),
            );
            assert!(
                matches!(got[0], ServerMsg::Joined { seat: 1, .. }),
                "{got:?}"
            );
            let resumed = last_state(&got).expect("resume");
            assert_eq!(resumed.view.seat, 1);
            assert_eq!(resumed.view.deals_played, 3);
            continue;
        }
        let turn = a_state.current_player.unwrap();
        let (conn, view) = match turn {
            0 => ("a", &a_state.view),
            1 => (
                "b2",
                &b_state
                    .as_ref()
                    .expect("only a back B is asked to play")
                    .view,
            ),
            _ => panic!("bots never wait"),
        };
        let action = view.legal[0];
        assert_eq!(
            error_code(&h.send(conn, json!({ "type": "act", "action": action }))),
            None
        );
    }
    assert!(b_state.is_some_and(|s| s.finished));
}

#[test]
fn reload_in_another_tab_moves_the_seat() {
    let mut h = Harness::new();
    let (code, token) = h.create("a", "A");
    let got = h.send(
        "a2",
        json!({ "type": "rejoin", "room": code, "token": token }),
    );
    assert!(matches!(got[0], ServerMsg::Joined { seat: 0, .. }));
    assert!(h.take("a").contains(&ServerMsg::Left));
    // The old tab no longer speaks for the seat.
    assert_eq!(
        error_code(&h.send("a", json!({ "type": "start" }))),
        Some(ErrorCode::NotInRoom)
    );
    assert_eq!(
        error_code(&h.send(
            "x",
            json!({ "type": "rejoin", "room": code, "token": "nope" })
        )),
        Some(ErrorCode::BadToken)
    );
}

#[test]
fn leaving_passes_the_host_and_the_last_one_out_closes_the_room() {
    let mut h = Harness::new();
    let (code, _) = h.create("a", "A");
    h.send("b", json!({ "type": "join", "room": code, "name": "B" }));
    let got = h.send("a", json!({ "type": "leave" }));
    assert_eq!(got, vec![ServerMsg::Left]);
    let ServerMsg::Room(info) = h.take("b").pop().unwrap() else {
        panic!()
    };
    assert_eq!(info.host, 1);
    assert_eq!(info.seats[0].kind, SeatKind::Empty);
    assert_eq!(h.store.rooms(), 1);
    h.send("b", json!({ "type": "leave" }));
    assert_eq!(h.store.rooms(), 0);
}

#[test]
fn a_lost_save_race_is_retried_and_a_long_one_gives_up() {
    let mut h = Harness::new();
    let (code, _) = h.create("a", "A");
    h.store.conflicts = 2;
    assert_eq!(
        error_code(&h.send("b", json!({ "type": "join", "room": code, "name": "B" }))),
        None
    );
    h.store.conflicts = 100;
    assert_eq!(
        error_code(&h.send("c", json!({ "type": "join", "room": code, "name": "C" }))),
        Some(ErrorCode::Busy)
    );
    h.store.conflicts = 0;
}

#[test]
fn moves_out_of_turn_are_refused() {
    let mut h = Harness::new();
    let (code, _) = h.create("a", "A");
    h.send("b", json!({ "type": "join", "room": code, "name": "B" }));
    h.send("a", json!({ "type": "start" }));
    let state = last_state(&h.take("a")).unwrap();
    let turn = state.current_player.unwrap();
    assert!(turn <= 1, "bots played up to a human's turn");
    let other = ["b", "a"][turn];
    let got = h.send(
        other,
        json!({ "type": "act", "action": { "type": "pass" } }),
    );
    assert_eq!(error_code(&got), Some(ErrorCode::NotYourTurn));
    let hint = h.send(["a", "b"][turn], json!({ "type": "hint" }));
    assert!(matches!(hint[0], ServerMsg::Hint { .. }));
}

#[test]
fn rooms_expire() {
    let mut h = Harness::new();
    h.create("a", "A");
    h.store.expire(h.now + 1000);
    assert_eq!(h.store.rooms(), 1);
    h.store.expire(h.now + 25 * 3600 * 1000);
    assert_eq!(h.store.rooms(), 0);
}

#[test]
fn a_database_outage_is_reported_not_panicked() {
    let mut h = Harness::new();
    let (code, _) = h.create("a", "A");
    h.store.outage = true;
    let got = h.send("b", json!({ "type": "join", "room": code, "name": "B" }));
    assert_eq!(error_code(&got), Some(ErrorCode::Busy));
    h.store.outage = false;
    assert_eq!(
        error_code(&h.send("b", json!({ "type": "join", "room": code, "name": "B" }))),
        None
    );
}

/// Lambda's runtime moves the handler between threads, so its future must be `Send`.
#[test]
fn the_handler_future_is_send() {
    fn assert_send<T: Send>(_: &T) {}
    let mut store = MemoryStore::default();
    let bots = Bots::new(None);
    let mut rng = StdRng::seed_from_u64(0);
    let conn = "c".to_string();
    let fut = handle(&mut store, &bots, &conn, "{}", 0, &mut rng);
    assert_send(&fut);
    drop(fut);
    let fut = disconnected(&mut store, &conn, 0);
    assert_send(&fut);
}

#[test]
fn a_short_match_then_a_rematch() {
    let mut h = Harness::new();
    h.create("a", "Amira");
    for _ in 0..2 {
        let got = h.send("a", json!({ "type": "start", "quick": true }));
        let mut state = last_state(&got).expect("the match started");
        assert_eq!(state.view.total_deals, 4);
        while !state.finished {
            let got = h.send("a", json!({ "type": "hint" }));
            let Some(ServerMsg::Hint { action }) = got.first() else {
                panic!("{got:?}")
            };
            let got = h.send("a", json!({ "type": "act", "action": action }));
            state = last_state(&got).unwrap();
        }
        assert_eq!(state.view.deals_played, 4);
    }
    // Without the option, the match is the full one.
    let got = h.send("a", json!({ "type": "start" }));
    assert_eq!(last_state(&got).unwrap().view.total_deals, 32);
}

/// The faces on the seats, in the last seating `conn` was told.
fn faces(h: &mut Harness, conn: &str) -> Vec<Option<String>> {
    match h.take(conn).pop() {
        Some(ServerMsg::Room(info)) => info.seats.into_iter().map(|s| s.face).collect(),
        other => panic!("expected the seating, got {other:?}"),
    }
}

#[test]
fn faces_travel_with_their_owners() {
    let mut h = Harness::new();
    let got = h.send(
        "a",
        json!({ "type": "create", "name": "Ana", "face": "12a4" }),
    );
    let ServerMsg::Joined { room, .. } = &got[0] else {
        panic!("{got:?}")
    };
    // A browser from before faces sends none; whatever is not a code is dropped.
    h.send("b", json!({ "type": "join", "room": room, "name": "Ben" }));
    h.send(
        "c",
        json!({ "type": "join", "room": room, "name": "Cleo", "face": "<b>hi</b>" }),
    );
    assert_eq!(faces(&mut h, "a"), [Some("12a4".into()), None, None, None]);
    // A new face shows at once, to everybody.
    h.send("b", json!({ "type": "face", "face": "1zz" }));
    assert_eq!(faces(&mut h, "a")[1].as_deref(), Some("1zz"));
    assert_eq!(faces(&mut h, "c")[1].as_deref(), Some("1zz"));
    h.send("b", json!({ "type": "face", "face": "x".repeat(41) }));
    assert_eq!(faces(&mut h, "a")[1], None);
}

/// The reactions `conn` was told about, as (seat, reaction).
fn reactions(h: &mut Harness, conn: &str) -> Vec<(u8, u8)> {
    h.take(conn)
        .into_iter()
        .filter_map(|m| match m {
            ServerMsg::React { seat, react } => Some((seat as u8, react)),
            _ => None,
        })
        .collect()
}

#[test]
fn reactions_reach_the_others_but_not_too_often() {
    let mut h = Harness::new();
    let (room, _) = h.create("a", "Ana");
    h.send("b", json!({ "type": "join", "room": room, "name": "Bo" }));
    h.send("c", json!({ "type": "join", "room": room, "name": "Cleo" }));
    for conn in ["a", "b", "c"] {
        h.take(conn);
    }
    // Everyone else sees it; the sender already showed it.
    assert!(h
        .send("b", json!({ "type": "react", "react": 7 }))
        .is_empty());
    assert_eq!(reactions(&mut h, "a"), [(1, 7)]);
    assert_eq!(reactions(&mut h, "c"), [(1, 7)]);
    // A second one right after is dropped, quietly; a moment later it goes.
    h.now += 400;
    assert!(h
        .send("b", json!({ "type": "react", "react": 2 }))
        .is_empty());
    assert!(reactions(&mut h, "a").is_empty());
    h.now += 700;
    h.send("b", json!({ "type": "react", "react": 2 }));
    assert_eq!(reactions(&mut h, "a"), [(1, 2)]);
    // Others have their own pace.
    h.send("c", json!({ "type": "react", "react": 0 }));
    assert_eq!(reactions(&mut h, "a"), [(2, 0)]);
    assert_eq!(reactions(&mut h, "b"), [(2, 0)]);
    // Numbers past the list are refused, and nobody hears of them.
    let got = h.send("a", json!({ "type": "react", "react": 32 }));
    assert_eq!(error_code(&got), Some(ErrorCode::BadRequest));
    assert!(reactions(&mut h, "b").is_empty());
    // Outside a room there is nobody to react to.
    let got = h.send("z", json!({ "type": "react", "react": 1 }));
    assert_eq!(error_code(&got), Some(ErrorCode::NotInRoom));
}

/// The messages `conn` got one by one, as (seat, name, text).
fn said(h: &mut Harness, conn: &str) -> Vec<(u8, String, String)> {
    h.take(conn)
        .into_iter()
        .filter_map(|m| match m {
            ServerMsg::Say(l) => Some((l.seat as u8, l.name, l.text)),
            _ => None,
        })
        .collect()
}

/// The texts of the chat sent to somebody who has just taken a seat.
fn chat_so_far(msgs: &[ServerMsg]) -> Option<Vec<String>> {
    msgs.iter().find_map(|m| match m {
        ServerMsg::Chat { lines } => Some(lines.iter().map(|l| l.text.clone()).collect()),
        _ => None,
    })
}

#[test]
fn messages_reach_everyone_in_the_room_and_nobody_else() {
    let mut h = Harness::new();
    let (room, _) = h.create("a", "Ana");
    h.send("b", json!({ "type": "join", "room": room, "name": "Bo" }));
    h.create("x", "Xi");
    for conn in ["a", "b", "x"] {
        h.take(conn);
    }
    // The writer hears it back: that is how their browser knows it arrived.
    h.send(
        "b",
        json!({ "type": "say", "text": "  مرحبا \n you\u{202E} 👋🏽 " }),
    );
    let line = (1, "Bo".to_string(), "مرحبا you 👋🏽".to_string());
    let heard = said(&mut h, "a");
    assert_eq!(heard, said(&mut h, "b"));
    assert_eq!(heard, [line]);
    assert!(said(&mut h, "x").is_empty());
    // Long messages are cut, empty ones refused.
    h.send("a", json!({ "type": "say", "text": "é".repeat(500) }));
    assert_eq!(said(&mut h, "b")[0].2.chars().count(), 140);
    let got = h.send("a", json!({ "type": "say", "text": " \n\u{202E} " }));
    assert_eq!(error_code(&got), Some(ErrorCode::BadRequest));
    assert!(said(&mut h, "b").is_empty());
    // Outside a room there is nobody to write to.
    let got = h.send("z", json!({ "type": "say", "text": "hi" }));
    assert_eq!(error_code(&got), Some(ErrorCode::NotInRoom));
}

#[test]
fn a_flood_of_messages_is_stopped() {
    let mut h = Harness::new();
    let (room, _) = h.create("a", "Ana");
    h.send("b", json!({ "type": "join", "room": room, "name": "Bo" }));
    h.take("a");
    let mut refused = 0;
    for i in 0..10 {
        let got = h.send("b", json!({ "type": "say", "text": format!("{i}") }));
        refused += (error_code(&got) == Some(ErrorCode::TooFast)) as usize;
    }
    assert_eq!(refused, 4);
    assert_eq!(said(&mut h, "a").len(), 6);
    // The others can still write, and so can they, a little later.
    assert_eq!(
        error_code(&h.send("a", json!({ "type": "say", "text": "stop" }))),
        None
    );
    h.now += 10_000;
    assert_eq!(
        error_code(&h.send("b", json!({ "type": "say", "text": "sorry" }))),
        None
    );
}

#[test]
fn the_chat_is_there_after_a_reload_and_goes_with_the_room() {
    let mut h = Harness::new();
    let (room, _) = h.create("a", "Ana");
    let got = h.send("b", json!({ "type": "join", "room": room, "name": "Bo" }));
    assert_eq!(chat_so_far(&got), Some(vec![]));
    let token = match &got[0] {
        ServerMsg::Joined { token, .. } => token.clone(),
        other => panic!("expected joined, got {other:?}"),
    };
    h.send("a", json!({ "type": "start", "quick": true }));
    h.send("a", json!({ "type": "say", "text": "one" }));
    h.drop_conn("b");
    h.send("a", json!({ "type": "say", "text": "two" }));
    let got = h.send(
        "b2",
        json!({ "type": "rejoin", "room": room, "token": token }),
    );
    assert_eq!(chat_so_far(&got), Some(vec!["one".into(), "two".into()]));
    // Only the last thirty are kept.
    for i in 0..40 {
        h.now += 5_000;
        h.send("a", json!({ "type": "say", "text": format!("{i}") }));
    }
    h.drop_conn("b2");
    let got = h.send(
        "b3",
        json!({ "type": "rejoin", "room": room, "token": token }),
    );
    let lines = chat_so_far(&got).unwrap();
    assert_eq!((lines.len(), lines[0].as_str()), (30, "10"));
    // Everyone leaves: the room and what was said in it are gone.
    h.send("a", json!({ "type": "leave" }));
    h.send("b3", json!({ "type": "leave" }));
    assert_eq!(h.store.rooms(), 0);
}

#[test]
fn rooms_saved_before_there_was_a_chat_still_load() {
    let (room, _) =
        lagrande_server::room::Room::create("ABCDE".into(), "Ana", "", &"a".into(), "t".into(), 1)
            .unwrap();
    let mut old = serde_json::to_value(&room).unwrap();
    old.as_object_mut().unwrap().remove("chat");
    let back: lagrande_server::room::Room = serde_json::from_value(old).unwrap();
    assert_eq!(back, room);
}
