//! # lagrande-core
//!
//! A pure, deterministic rules engine for La Grande, a 4-player card game
//! of seven trick-avoidance games plus Jack's Ladder. See `docs/RULES.md` for the rules and
//! `docs/ARCHITECTURE.md` for how this crate fits into the system.
//!
//! The main entry point is [`Match`]:
//!
//! ```
//! use lagrande_core::{Match, RuleConfig, bot::{Bot, RandomBot}};
//!
//! let mut game = Match::new(42, RuleConfig::default());
//! let mut bots: Vec<RandomBot> = (0..4).map(|s| RandomBot::new(s as u64)).collect();
//! while let Some(seat) = game.current_player() {
//!     let action = bots[seat].choose(&game.view(seat));
//!     game.apply(seat, action).unwrap();
//! }
//! assert_eq!(game.history().len(), 32); // 4 masters x 8 games
//! ```

pub mod bot;
pub mod card;
pub mod contract;
pub mod deal;
pub mod determinize;
pub mod draw;
pub mod encode;
pub mod game;
pub mod guided;
pub mod ismcts;
pub mod nn;
pub mod seat;
pub mod target;
pub mod view;

pub use card::{full_deck, Card, CardSet, Rank, Suit};
pub use contract::{Contract, ContractSet};
pub use deal::{Deal, Move, PlayError, TrickRecord};
pub use game::{
    add_points, Action, ActionError, DealSummary, Event, Match, Phase, RuleConfig, RESET_TOTALS,
};
pub use seat::{dealer_for, left_of, right_of, Seat, NUM_PLAYERS};
pub use view::PlayerView;
