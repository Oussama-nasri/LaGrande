//! WebAssembly bindings: the web client runs the real engine and bots in the
//! browser, inside a Web Worker, so a thinking bot never freezes the page.
//!
//! The interface is one function, [`handle`]: a JSON request in, a JSON
//! response out (`{"ok": ...}` or `{"error": "..."}`). Every value uses the
//! engine's own serde format (`PlayerView`, `Action`, `Event`, ...), which is
//! also what the server will send over WebSockets, so the client speaks one
//! protocol whether it plays offline or online.
//!
//! No `wasm-bindgen` is needed: the exports at the bottom pass bytes through
//! linear memory, and `client/src/engine/wasm.ts` is the matching JS side.

use std::cell::RefCell;
use std::sync::Arc;

use lagrande_core::bot::{bot_by_name, Bot, HeuristicBot};
use lagrande_core::draw::draw_for_master;
use lagrande_core::encode::OBS_SIZE;
use lagrande_core::nn::{NeuralBot, PolicyValueNet};
use lagrande_core::target::{TargetingBot, Temper};
use lagrande_core::{Action, Contract, Event, Match, RuleConfig, Seat, NUM_PLAYERS};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};

/// A request from the client.
#[derive(Deserialize)]
#[serde(tag = "cmd", rename_all = "snake_case")]
pub enum Request {
    /// The eight games with names, rules text and point totals.
    Contracts,
    /// The draw for the first master: rounds of drawn cards and the winner.
    Draw { seed: u32 },
    /// Starts a match. `bots` names one player per seat; the human's entry is ignored.
    New {
        seed: u32,
        human: Seat,
        bots: Vec<String>,
        #[serde(default)]
        first_master: Seat,
        /// A short match of four games.
        #[serde(default)]
        quick: bool,
        /// Plays this game first, whatever the master would choose: the guided
        /// first game uses it.
        #[serde(default)]
        opening: Option<Contract>,
    },
    /// Rebuilds a match from `save` output.
    Restore { saved: SavedGame },
    /// The human's view, whose turn it is, and whether the match is over.
    State,
    /// Plays the human's action.
    Act { action: Action },
    /// Lets the bot whose turn it is play one action.
    BotStep,
    /// A suggested action for the human.
    Hint,
    /// Every finished deal, for the score sheet.
    History,
    /// The match as a small JSON object (seed + moves), for `restore`.
    Save,
}

/// Enough to rebuild a match exactly.
#[derive(Clone, Serialize, Deserialize)]
pub struct SavedGame {
    pub seed: u64,
    pub first_master: Seat,
    pub human: Seat,
    pub bots: Vec<String>,
    #[serde(default)]
    pub quick: bool,
    pub log: Vec<(Seat, Action)>,
}

/// A match between one human seat and three bots.
pub struct Session {
    game: Match,
    seed: u64,
    human: Seat,
    bot_names: Vec<String>,
    bots: Vec<Option<Box<dyn Bot>>>,
    advisor: HeuristicBot,
}

/// The engine state held by the worker: at most one match and one network.
#[derive(Default)]
pub struct Engine {
    session: Option<Session>,
    model: Option<Arc<PolicyValueNet>>,
}

impl Engine {
    /// Loads a trained network (`.lgw` bytes) for `nn` bots. Returns its shape,
    /// such as `"490-512-512-256-41"`.
    pub fn load_model(&mut self, bytes: &[u8]) -> Result<String, String> {
        let net = PolicyValueNet::from_bytes(bytes).map_err(|e| e.to_string())?;
        let mut sizes = vec![OBS_SIZE];
        sizes.extend(net.trunk.iter().map(|l| l.out_dim));
        sizes.push(net.policy.out_dim);
        self.model = Some(Arc::new(net));
        Ok(sizes
            .iter()
            .map(|s| s.to_string())
            .collect::<Vec<_>>()
            .join("-"))
    }

    /// Handles one JSON request and returns the JSON response.
    pub fn handle(&mut self, request: &str) -> String {
        let response = match serde_json::from_str::<Request>(request) {
            Ok(request) => self.dispatch(request),
            Err(e) => Err(format!("bad request: {e}")),
        };
        match response {
            Ok(value) => json!({ "ok": value }).to_string(),
            Err(message) => json!({ "error": message }).to_string(),
        }
    }

    fn dispatch(&mut self, request: Request) -> Result<Value, String> {
        match request {
            Request::Contracts => Ok(contracts()),
            Request::Draw { seed } => Ok(json!(draw_for_master(seed as u64))),
            Request::New {
                seed,
                human,
                bots,
                first_master,
                quick,
                opening,
            } => {
                let seed = seed as u64;
                let master = first_master % NUM_PLAYERS;
                let mut game = Match::with_first_master(seed, RuleConfig::for_match(quick), master);
                if let Some(contract) = opening {
                    game.apply(master, Action::ChooseContract(contract))
                        .map_err(|e| e.to_string())?;
                }
                self.session = Some(self.build(game, seed, human, bots)?);
                self.state()
            }
            Request::Restore { saved } => {
                let game = Match::replay(
                    saved.seed,
                    RuleConfig::for_match(saved.quick),
                    saved.first_master,
                    &saved.log,
                )
                .map_err(|(i, e)| format!("saved move {i} is invalid: {e}"))?;
                self.session = Some(self.build(game, saved.seed, saved.human, saved.bots)?);
                self.state()
            }
            Request::State => self.state(),
            Request::Act { action } => {
                let s = self.session_mut()?;
                if s.game.current_player() != Some(s.human) {
                    return Err("it is not your turn".into());
                }
                let events = s.game.apply(s.human, action).map_err(|e| e.to_string())?;
                self.with_state(json!({ "events": events }))
            }
            Request::BotStep => {
                let s = self.session_mut()?;
                let seat = s.game.current_player().ok_or("the match is over")?;
                let bot = s.bots[seat].as_mut().ok_or("it is the human's turn")?;
                let action = bot.choose(&s.game.view(seat));
                let events: Vec<Event> = s.game.apply(seat, action).map_err(|e| e.to_string())?;
                self.with_state(json!({ "seat": seat, "action": action, "events": events }))
            }
            Request::Hint => {
                let s = self.session_mut()?;
                if s.game.current_player() != Some(s.human) {
                    return Err("it is not your turn".into());
                }
                let view = s.game.view(s.human);
                Ok(json!(s.advisor.choose(&view)))
            }
            Request::History => Ok(json!(self.session()?.game.history())),
            Request::Save => {
                let s = self.session()?;
                Ok(json!(SavedGame {
                    seed: s.seed,
                    first_master: s.game.first_master(),
                    human: s.human,
                    bots: s.bot_names.clone(),
                    quick: s.game.config().quick,
                    log: s.game.log().to_vec(),
                }))
            }
        }
    }

    fn session(&self) -> Result<&Session, String> {
        self.session
            .as_ref()
            .ok_or_else(|| "no match started".into())
    }

    fn session_mut(&mut self) -> Result<&mut Session, String> {
        self.session
            .as_mut()
            .ok_or_else(|| "no match started".into())
    }

    fn state(&self) -> Result<Value, String> {
        let s = self.session()?;
        Ok(json!({
            // Collected cards stay face down for the human: only the last trick shows.
            "view": s.game.view(s.human).at_the_table(),
            "current_player": s.game.current_player(),
            "finished": s.game.is_finished(),
        }))
    }

    /// Adds `state` to a response object.
    fn with_state(&self, mut value: Value) -> Result<Value, String> {
        value["state"] = self.state()?;
        Ok(value)
    }

    fn build(
        &self,
        game: Match,
        seed: u64,
        human: Seat,
        bot_names: Vec<String>,
    ) -> Result<Session, String> {
        if human >= NUM_PLAYERS {
            return Err(format!("seat {human} does not exist"));
        }
        if bot_names.len() != NUM_PLAYERS {
            return Err(format!(
                "expected {NUM_PLAYERS} seat names, got {}",
                bot_names.len()
            ));
        }
        let mut bots = Vec::with_capacity(NUM_PLAYERS);
        for (seat, name) in bot_names.iter().enumerate() {
            bots.push(if seat == human {
                None
            } else {
                // A different seed per seat, all derived from the match seed.
                let bot_seed = seed.wrapping_mul(0x9E37_79B9_7F4A_7C15) ^ (seat as u64 + 1);
                Some(self.make_bot(name, bot_seed)?)
            });
        }
        Ok(Session {
            game,
            seed,
            human,
            bot_names,
            bots,
            advisor: HeuristicBot::new(seed ^ 0x00AD_715E),
        })
    }

    /// The engine's bot names, plus `nn` for the loaded network.
    fn make_bot(&self, name: &str, seed: u64) -> Result<Box<dyn Bot>, String> {
        if name == "nn" {
            let net = self.model.clone().ok_or("no network loaded")?;
            return Ok(Box::new(NeuralBot::new(net, "nn", seed)));
        }
        let temper = name
            .split_once(':')
            .and_then(|(prefix, inner)| Some((Temper::from_prefix(prefix)?, inner)));
        if let Some((temper, "nn")) = temper {
            let net = self.model.clone().ok_or("no network loaded")?;
            let inner = NeuralBot::new(net, "nn", seed);
            return Ok(Box::new(TargetingBot::with_temper(inner, temper, seed)));
        }
        if name.starts_with("nn:") || temper.is_some_and(|(_, inner)| inner.starts_with("nn:")) {
            return Err(
                "the browser cannot read model files: load the model and use \"nn\"".into(),
            );
        }
        bot_by_name(name, seed)
    }
}

#[derive(Serialize)]
struct ContractInfo {
    id: Contract,
    index: usize,
    name: &'static str,
    description: &'static str,
    trick_game: bool,
    base_total: i32,
}

fn contracts() -> Value {
    let list: Vec<ContractInfo> = Contract::ALL
        .iter()
        .map(|&c| ContractInfo {
            id: c,
            index: c.index(),
            name: c.name(),
            description: c.description(),
            trick_game: c.is_trick_game(),
            base_total: c.base_total(),
        })
        .collect();
    json!(list)
}

// ---------------------------------------------------------------------------
// WebAssembly exports. JS writes a request into memory from `lg_alloc`, calls
// `lg_handle` or `lg_load_model`, then reads the reply at `lg_reply_ptr` /
// `lg_reply_len`.
// ---------------------------------------------------------------------------

thread_local! {
    static ENGINE: RefCell<Engine> = RefCell::new(Engine::default());
    static REPLY: RefCell<Vec<u8>> = const { RefCell::new(Vec::new()) };
}

fn set_reply(text: String) {
    REPLY.with(|r| *r.borrow_mut() = text.into_bytes());
}

/// # Safety
/// Called from JS only. Returns a buffer of `len` bytes that JS must give back
/// with `lg_free`.
#[no_mangle]
pub extern "C" fn lg_alloc(len: usize) -> *mut u8 {
    let mut buf = Vec::<u8>::with_capacity(len.max(1));
    let ptr = buf.as_mut_ptr();
    std::mem::forget(buf);
    ptr
}

/// # Safety
/// `ptr` and `len` must come from one `lg_alloc` call.
#[no_mangle]
pub unsafe extern "C" fn lg_free(ptr: *mut u8, len: usize) {
    drop(Vec::from_raw_parts(ptr, 0, len.max(1)));
}

/// # Safety
/// `ptr..ptr+len` must be UTF-8 bytes written by JS into an `lg_alloc` buffer.
#[no_mangle]
pub unsafe extern "C" fn lg_handle(ptr: *const u8, len: usize) {
    let bytes = std::slice::from_raw_parts(ptr, len);
    let reply = match std::str::from_utf8(bytes) {
        Ok(request) => ENGINE.with(|e| e.borrow_mut().handle(request)),
        Err(_) => json!({ "error": "request is not UTF-8" }).to_string(),
    };
    set_reply(reply);
}

/// # Safety
/// `ptr..ptr+len` must be the `.lgw` bytes written by JS into an `lg_alloc` buffer.
#[no_mangle]
pub unsafe extern "C" fn lg_load_model(ptr: *const u8, len: usize) {
    let bytes = std::slice::from_raw_parts(ptr, len);
    let reply = match ENGINE.with(|e| e.borrow_mut().load_model(bytes)) {
        Ok(shape) => json!({ "ok": shape }),
        Err(message) => json!({ "error": message }),
    };
    set_reply(reply.to_string());
}

#[no_mangle]
pub extern "C" fn lg_reply_ptr() -> *const u8 {
    REPLY.with(|r| r.borrow().as_ptr())
}

#[no_mangle]
pub extern "C" fn lg_reply_len() -> usize {
    REPLY.with(|r| r.borrow().len())
}

/// The engine never asks the OS for randomness: every random choice is seeded.
#[cfg(target_arch = "wasm32")]
fn no_os_randomness(_: &mut [u8]) -> Result<(), getrandom::Error> {
    Err(getrandom::Error::UNSUPPORTED)
}
#[cfg(target_arch = "wasm32")]
getrandom::register_custom_getrandom!(no_os_randomness);

#[cfg(test)]
mod tests {
    use super::*;

    fn call(engine: &mut Engine, request: Value) -> Value {
        let reply: Value = serde_json::from_str(&engine.handle(&request.to_string())).unwrap();
        assert!(reply.get("error").is_none(), "{request} -> {reply}");
        reply["ok"].clone()
    }

    fn play_out(engine: &mut Engine) {
        loop {
            let state = call(engine, json!({ "cmd": "state" }));
            if state["finished"] == true {
                break;
            }
            if state["current_player"] == state["view"]["seat"] {
                let action = call(engine, json!({ "cmd": "hint" }));
                call(engine, json!({ "cmd": "act", "action": action }));
            } else {
                call(engine, json!({ "cmd": "bot_step" }));
            }
        }
    }

    #[test]
    fn a_full_match_plays_and_restores() {
        let mut engine = Engine::default();
        call(
            &mut engine,
            json!({ "cmd": "new", "seed": 7, "human": 0,
                    "bots": ["human", "heuristic", "random", "ismcts:20"] }),
        );
        play_out(&mut engine);
        assert_eq!(
            call(&mut engine, json!({ "cmd": "history" }))
                .as_array()
                .map(Vec::len),
            Some(32)
        );

        let saved = call(&mut engine, json!({ "cmd": "save" }));
        let final_view = call(&mut engine, json!({ "cmd": "state" }));
        let mut other = Engine::default();
        let restored = call(&mut other, json!({ "cmd": "restore", "saved": saved }));
        assert_eq!(restored, final_view);
    }

    #[test]
    fn a_short_match_and_its_save() {
        let mut engine = Engine::default();
        let bots = [
            "human",
            "heuristic",
            "hunter:heuristic",
            "trickster:ismcts:20",
        ];
        let state = call(
            &mut engine,
            json!({ "cmd": "new", "seed": 3, "human": 0, "bots": bots, "first_master": 2,
                    "quick": true, "opening": "kill_the_king" }),
        );
        assert_eq!(state["view"]["contract"], "kill_the_king");
        assert_eq!(state["view"]["total_deals"], 4);
        play_out(&mut engine);
        let deals = call(&mut engine, json!({ "cmd": "history" }));
        assert_eq!(deals.as_array().map(Vec::len), Some(4));
        let saved = call(&mut engine, json!({ "cmd": "save" }));
        let end = call(&mut engine, json!({ "cmd": "state" }));
        let mut other = Engine::default();
        assert_eq!(
            call(&mut other, json!({ "cmd": "restore", "saved": saved })),
            end
        );
    }

    #[test]
    fn errors_are_reported_not_panicked() {
        let mut engine = Engine::default();
        let reply: Value = serde_json::from_str(&engine.handle(r#"{"cmd":"state"}"#)).unwrap();
        assert_eq!(reply["error"], "no match started");
        let reply: Value = serde_json::from_str(&engine.handle("nonsense")).unwrap();
        assert!(reply["error"].as_str().unwrap().starts_with("bad request"));
        call(
            &mut engine,
            json!({ "cmd": "new", "seed": 1, "human": 2, "bots": ["random", "random", "human", "random"] }),
        );
        let reply: Value = serde_json::from_str(
            &engine.handle(r#"{"cmd":"act","action":{"type":"play_card","value":"AS"}}"#),
        )
        .unwrap();
        assert!(reply.get("error").is_some());
    }

    #[test]
    fn contracts_lists_all_eight_games_and_views_hide_hands() {
        let mut engine = Engine::default();
        let list = call(&mut engine, json!({ "cmd": "contracts" }));
        assert_eq!(list.as_array().map(Vec::len), Some(8));
        assert_eq!(list[7]["id"], "jacks_ladder");
        let state = call(
            &mut engine,
            json!({ "cmd": "new", "seed": 3, "human": 2, "bots": ["heuristic", "heuristic", "human", "heuristic"], "first_master": 1 }),
        );
        assert_eq!(state["view"]["seat"], 2);
        assert_eq!(state["view"]["hand"].as_array().map(Vec::len), Some(8));
    }

    #[test]
    fn the_network_bot_plays_from_loaded_bytes() {
        let mut engine = Engine::default();
        let bytes = PolicyValueNet::random(&[16], 5).to_bytes();
        assert_eq!(engine.load_model(&bytes).unwrap(), "490-16-41");
        assert!(engine.load_model(b"junk").is_err());
        call(
            &mut engine,
            json!({ "cmd": "new", "seed": 9, "human": 0, "bots": ["human", "nn", "target:nn", "grudge:nn"] }),
        );
        play_out(&mut engine);
    }
}
