//! The full match: 4 masters × 8 deals.

use std::fmt;

use rand::SeedableRng;
use rand_chacha::ChaCha8Rng;
use serde::{Deserialize, Serialize};

use crate::card::{Card, CardSet};
use crate::contract::{Contract, ContractSet};
use crate::deal::{shuffle_and_deal, Deal, Move, PlayError, PlayOutcome, TrickRecord};
use crate::seat::{dealer_for, left_of, Seat, NUM_PLAYERS};
use crate::view::PlayerView;

/// A player whose match total is exactly one of these when a deal ends goes
/// back to 0.
pub const RESET_TOTALS: [i32; 3] = [500, 1000, 1500];

/// How many finished deals [`Match::recent_points`] looks back over.
pub const RECENT_DEALS: usize = 3;

/// Adds a deal's points to the match totals. Returns the seats that landed
/// exactly on one of [`RESET_TOTALS`] and went back to 0.
pub fn add_points(totals: &mut [i32; NUM_PLAYERS], points: [i32; NUM_PLAYERS]) -> Vec<Seat> {
    let mut resets = Vec::new();
    for seat in 0..NUM_PLAYERS {
        totals[seat] += points[seat];
        if RESET_TOTALS.contains(&totals[seat]) {
            totals[seat] = 0;
            resets.push(seat);
        }
    }
    resets
}

/// Rule options. The defaults are the house rules in `docs/RULES.md`.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct RuleConfig {
    /// Deal before the master chooses a game, so they choose knowing their hand.
    pub master_sees_hand_before_choosing: bool,
    /// A short match: everyone is master for one game instead of eight, and no
    /// game is played twice. Jack's Ladder is left out (see `games`).
    #[serde(default)]
    pub quick: bool,
}

impl RuleConfig {
    /// The short match: four deals instead of 32.
    pub fn quick() -> RuleConfig {
        RuleConfig {
            quick: true,
            ..RuleConfig::default()
        }
    }

    /// The full match, or the short one.
    pub fn for_match(quick: bool) -> RuleConfig {
        RuleConfig {
            quick,
            ..RuleConfig::default()
        }
    }

    /// The games a master starts with. A short match leaves out Jack's Ladder:
    /// it is the one game that rewards its winner, so whoever chose first would
    /// always take it and win too often.
    fn games(&self) -> ContractSet {
        let mut games = ContractSet::ALL;
        if self.quick {
            games.remove(Contract::JacksLadder);
        }
        games
    }

    /// How many deals a match has.
    pub fn total_deals(&self) -> usize {
        if self.quick {
            NUM_PLAYERS
        } else {
            NUM_PLAYERS * Contract::ALL.len()
        }
    }
}

impl Default for RuleConfig {
    fn default() -> Self {
        RuleConfig {
            master_sees_hand_before_choosing: true,
            quick: false,
        }
    }
}

/// Everything a player can do. Humans, bots and the network all use this type.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(tag = "type", content = "value", rename_all = "snake_case")]
pub enum Action {
    ChooseContract(Contract),
    PlayCard(Card),
    /// Jack's Ladder only, and only when no card fits.
    Pass,
}

impl fmt::Display for Action {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Action::ChooseContract(c) => write!(f, "choose {c}"),
            Action::PlayCard(c) => write!(f, "play {c}"),
            Action::Pass => write!(f, "pass"),
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Phase {
    /// The master is choosing the next game.
    ChoosingContract,
    /// A deal is being played.
    Playing,
    /// Every deal is done.
    Finished,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "error", rename_all = "snake_case")]
pub enum ActionError {
    MatchFinished,
    NotYourTurn {
        expected: Seat,
    },
    /// For example playing a card while the master is choosing a game.
    WrongPhase {
        phase: Phase,
    },
    ContractUnavailable {
        contract: Contract,
    },
    Play {
        reason: PlayError,
    },
}

impl fmt::Display for ActionError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            ActionError::MatchFinished => write!(f, "the match is finished"),
            ActionError::NotYourTurn { expected } => write!(f, "it is seat {expected}'s turn"),
            ActionError::WrongPhase { phase } => {
                write!(f, "that action is not allowed during {phase:?}")
            }
            ActionError::ContractUnavailable { contract } => {
                write!(f, "{contract} has already been played by this master")
            }
            ActionError::Play { reason } => write!(f, "{reason}"),
        }
    }
}

impl std::error::Error for ActionError {}

/// Something that happened, for clients to animate and servers to broadcast.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "event", rename_all = "snake_case")]
pub enum Event {
    HandsDealt {
        master: Seat,
        dealer: Seat,
    },
    ContractChosen {
        master: Seat,
        contract: Contract,
    },
    CardPlayed {
        seat: Seat,
        card: Card,
    },
    /// Jack's Ladder: the player had no card that fits.
    Passed {
        seat: Seat,
    },
    /// Jack's Ladder: the player emptied their hand. `place` 0 is first.
    PlayerFinished {
        seat: Seat,
        place: usize,
        points: i32,
    },
    TrickCompleted {
        trick: TrickRecord,
    },
    /// La Grande: the player took all 32 cards. `points` replaces the deal's
    /// trick points (-320, or -640 for the master).
    TookEverything {
        seat: Seat,
        points: i32,
    },
    DealEnded {
        contract: Contract,
        /// Points scored, the master's doubling included.
        points: [i32; NUM_PLAYERS],
        /// Match totals after this deal, resets applied.
        totals: [i32; NUM_PLAYERS],
        /// Who landed exactly on 500, 1000 or 1500 and went back to 0.
        resets: Vec<Seat>,
    },
    MasterChanged {
        master: Seat,
    },
    MatchEnded {
        totals: [i32; NUM_PLAYERS],
        winners: Vec<Seat>,
    },
}

/// The record of one finished deal.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct DealSummary {
    pub master: Seat,
    pub contract: Contract,
    pub initial_hands: [CardSet; NUM_PLAYERS],
    /// Every move, passes included.
    pub moves: Vec<Move>,
    pub tricks: Vec<TrickRecord>,
    /// Jack's Ladder: who emptied their hand first and second.
    pub finish_order: Vec<Seat>,
    /// La Grande: who took all 32 cards, if anyone did.
    #[serde(default)]
    pub swept_by: Option<Seat>,
    /// Points before the master's doubling.
    pub base_points: [i32; NUM_PLAYERS],
    /// Points scored, the master's doubling included.
    pub points: [i32; NUM_PLAYERS],
    /// Who landed exactly on 500, 1000 or 1500 and went back to 0.
    #[serde(default)]
    pub resets: Vec<Seat>,
}

impl DealSummary {
    /// Base points this deal handed out in total: the contract's points, or
    /// the sweep reward in La Grande.
    pub fn expected_base_total(&self) -> i32 {
        if self.swept_by.is_some() {
            crate::contract::SWEEP_POINTS
        } else {
            self.contract.base_total()
        }
    }
}

/// A full match. Fully determined by `(seed, config, first_master, log)`.
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Match {
    config: RuleConfig,
    seed: u64,
    first_master: Seat,
    rng: ChaCha8Rng,
    phase: Phase,
    master: Seat,
    masters_completed: usize,
    remaining: ContractSet,
    /// Hands dealt before the master chooses (when the config says so).
    pending_hands: Option<[CardSet; NUM_PLAYERS]>,
    deal: Option<Deal>,
    totals: [i32; NUM_PLAYERS],
    history: Vec<DealSummary>,
    log: Vec<(Seat, Action)>,
}

impl Match {
    /// A new match with seat 0 as the first master.
    pub fn new(seed: u64, config: RuleConfig) -> Match {
        Match::with_first_master(seed, config, 0)
    }

    pub fn with_first_master(seed: u64, config: RuleConfig, first_master: Seat) -> Match {
        assert!(first_master < NUM_PLAYERS);
        let mut m = Match {
            remaining: config.games(),
            config,
            seed,
            first_master,
            rng: ChaCha8Rng::seed_from_u64(seed),
            phase: Phase::ChoosingContract,
            master: first_master,
            masters_completed: 0,
            pending_hands: None,
            deal: None,
            totals: [0; NUM_PLAYERS],
            history: Vec::new(),
            log: Vec::new(),
        };
        m.start_choosing(&mut Vec::new());
        m
    }

    /// Rebuilds a match by replaying its action log.
    pub fn replay(
        seed: u64,
        config: RuleConfig,
        first_master: Seat,
        log: &[(Seat, Action)],
    ) -> Result<Match, (usize, ActionError)> {
        let mut m = Match::with_first_master(seed, config, first_master);
        for (i, &(seat, action)) in log.iter().enumerate() {
            m.apply(seat, action).map_err(|e| (i, e))?;
        }
        Ok(m)
    }

    fn start_choosing(&mut self, events: &mut Vec<Event>) {
        self.phase = Phase::ChoosingContract;
        if self.config.master_sees_hand_before_choosing {
            self.pending_hands = Some(shuffle_and_deal(self.master, &mut self.rng));
            events.push(Event::HandsDealt {
                master: self.master,
                dealer: dealer_for(self.master),
            });
        }
    }

    pub fn config(&self) -> &RuleConfig {
        &self.config
    }

    pub fn seed(&self) -> u64 {
        self.seed
    }

    pub fn first_master(&self) -> Seat {
        self.first_master
    }

    pub fn phase(&self) -> Phase {
        self.phase
    }

    pub fn master(&self) -> Seat {
        self.master
    }

    /// How many players have finished their deals as master.
    pub fn masters_completed(&self) -> usize {
        self.masters_completed
    }

    /// Games the current master may choose: in a short match, those nobody has
    /// played yet.
    pub fn remaining_contracts(&self) -> ContractSet {
        self.remaining
    }

    /// The deal in progress, if any.
    pub fn deal(&self) -> Option<&Deal> {
        self.deal.as_ref()
    }

    pub fn totals(&self) -> [i32; NUM_PLAYERS] {
        self.totals
    }

    /// Points each seat scored over the last [`RECENT_DEALS`] finished deals.
    pub fn recent_points(&self) -> [i32; NUM_PLAYERS] {
        let mut sums = [0; NUM_PLAYERS];
        for deal in self.history.iter().rev().take(RECENT_DEALS) {
            for (sum, points) in sums.iter_mut().zip(deal.points) {
                *sum += points;
            }
        }
        sums
    }

    pub fn history(&self) -> &[DealSummary] {
        &self.history
    }

    pub fn log(&self) -> &[(Seat, Action)] {
        &self.log
    }

    pub fn is_finished(&self) -> bool {
        self.phase == Phase::Finished
    }

    /// Seats with the lowest total (points are bad).
    pub fn leaders(&self) -> Vec<Seat> {
        let best = *self.totals.iter().min().expect("4 players");
        (0..NUM_PLAYERS)
            .filter(|&s| self.totals[s] == best)
            .collect()
    }

    /// The hand `seat` holds right now (before or during a deal).
    pub fn hand(&self, seat: Seat) -> CardSet {
        match (&self.deal, &self.pending_hands) {
            (Some(deal), _) => deal.hand(seat),
            (None, Some(hands)) => hands[seat],
            (None, None) => CardSet::EMPTY,
        }
    }

    pub fn current_player(&self) -> Option<Seat> {
        match self.phase {
            Phase::ChoosingContract => Some(self.master),
            Phase::Playing => self.deal.as_ref().and_then(Deal::to_play),
            Phase::Finished => None,
        }
    }

    /// Actions the current player may take.
    pub fn legal_actions(&self) -> Vec<Action> {
        match self.phase {
            Phase::ChoosingContract => self.remaining.iter().map(Action::ChooseContract).collect(),
            Phase::Playing => {
                let deal = self.deal.as_ref().expect("a deal is in progress");
                match deal.to_play() {
                    Some(seat) => {
                        let mut actions: Vec<Action> = deal
                            .legal_moves(seat)
                            .iter()
                            .map(Action::PlayCard)
                            .collect();
                        if deal.may_pass(seat) {
                            actions.push(Action::Pass);
                        }
                        actions
                    }
                    None => Vec::new(),
                }
            }
            Phase::Finished => Vec::new(),
        }
    }

    /// Applies one action and returns what happened.
    pub fn apply(&mut self, seat: Seat, action: Action) -> Result<Vec<Event>, ActionError> {
        let expected = self.current_player().ok_or(ActionError::MatchFinished)?;
        if seat != expected {
            return Err(ActionError::NotYourTurn { expected });
        }
        let mut events = Vec::new();
        match (self.phase, action) {
            (Phase::ChoosingContract, Action::ChooseContract(contract)) => {
                if !self.remaining.contains(contract) {
                    return Err(ActionError::ContractUnavailable { contract });
                }
                let hands = match self.pending_hands.take() {
                    Some(hands) => hands,
                    None => {
                        events.push(Event::HandsDealt {
                            master: self.master,
                            dealer: dealer_for(self.master),
                        });
                        shuffle_and_deal(self.master, &mut self.rng)
                    }
                };
                // Announce the choice before the deal event so clients see it in order.
                events.insert(
                    0,
                    Event::ContractChosen {
                        master: self.master,
                        contract,
                    },
                );
                self.deal = Some(Deal::new(contract, self.master, hands));
                self.phase = Phase::Playing;
            }
            (Phase::Playing, Action::PlayCard(_) | Action::Pass) => {
                let deal = self.deal.as_mut().expect("a deal is in progress");
                let result: Result<PlayOutcome, PlayError> = match action {
                    Action::PlayCard(card) => deal.play(seat, card),
                    _ => deal.pass(seat),
                };
                let outcome = result.map_err(|reason| ActionError::Play { reason })?;
                events.push(match action {
                    Action::PlayCard(card) => Event::CardPlayed { seat, card },
                    _ => Event::Passed { seat },
                });
                if let Some(trick) = outcome.completed_trick {
                    events.push(Event::TrickCompleted { trick });
                }
                if let Some(seat) = outcome.swept_by {
                    let points = deal.points()[seat];
                    events.push(Event::TookEverything { seat, points });
                }
                if let Some(place) = outcome.finished_place {
                    let points = deal.points()[seat];
                    events.push(Event::PlayerFinished {
                        seat,
                        place,
                        points,
                    });
                }
                if outcome.deal_finished {
                    self.finish_deal(&mut events);
                }
            }
            (phase, _) => return Err(ActionError::WrongPhase { phase }),
        }
        self.log.push((seat, action));
        Ok(events)
    }

    fn finish_deal(&mut self, events: &mut Vec<Event>) {
        let deal = self.deal.take().expect("a deal is in progress");
        let points = deal.points();
        let resets = add_points(&mut self.totals, points);
        self.remaining.remove(deal.contract());
        events.push(Event::DealEnded {
            contract: deal.contract(),
            points,
            totals: self.totals,
            resets: resets.clone(),
        });
        self.history.push(DealSummary {
            master: deal.master(),
            contract: deal.contract(),
            initial_hands: deal.initial_hands(),
            moves: deal.moves().to_vec(),
            tricks: deal.tricks().to_vec(),
            finish_order: deal.finish_order().to_vec(),
            swept_by: deal.swept_by(),
            base_points: deal.base_points(),
            points,
            resets,
        });

        if self.config.quick || self.remaining.is_empty() {
            self.masters_completed += 1;
            if self.masters_completed == NUM_PLAYERS {
                self.phase = Phase::Finished;
                events.push(Event::MatchEnded {
                    totals: self.totals,
                    winners: self.leaders(),
                });
                return;
            }
            self.master = left_of(self.master);
            if !self.config.quick {
                self.remaining = ContractSet::ALL;
            }
            events.push(Event::MasterChanged {
                master: self.master,
            });
        }
        self.start_choosing(events);
    }

    /// What `seat` is allowed to see. This is the only state a client or bot receives.
    pub fn view(&self, seat: Seat) -> PlayerView {
        let legal = if self.current_player() == Some(seat) {
            self.legal_actions()
        } else {
            Vec::new()
        };
        let mut hand_sizes = [0u32; NUM_PLAYERS];
        for (s, size) in hand_sizes.iter_mut().enumerate() {
            *size = self.hand(s).len();
        }
        let deal = self.deal.as_ref();
        let contract = deal.map(Deal::contract);
        PlayerView {
            seat,
            phase: self.phase,
            master: self.master,
            dealer: dealer_for(self.master),
            masters_completed: self.masters_completed,
            deals_played: self.history.len(),
            total_deals: self.config.total_deals(),
            remaining: self.remaining,
            contract,
            hand: self.hand(seat),
            hand_sizes,
            to_play: self.current_player(),
            leader: deal
                .filter(|d| d.contract().is_trick_game())
                .map(Deal::leader),
            current_trick: deal.map(Deal::current_trick_plays).unwrap_or_default(),
            tricks: deal.map(|d| d.tricks().to_vec()).unwrap_or_default(),
            taken: deal.map_or([CardSet::EMPTY; NUM_PLAYERS], Deal::taken),
            tricks_won: deal.map_or([0; NUM_PLAYERS], |d| {
                let mut won = [0u32; NUM_PLAYERS];
                d.tricks().iter().for_each(|t| won[t.winner] += 1);
                won
            }),
            table: deal.map_or(CardSet::EMPTY, Deal::table),
            finished: deal.map(|d| d.finish_order().to_vec()).unwrap_or_default(),
            moves: deal.map(|d| d.moves().to_vec()).unwrap_or_default(),
            deal_points: deal.map_or([0; NUM_PLAYERS], Deal::points),
            totals: self.totals,
            recent_points: self.recent_points(),
            legal,
        }
    }
}
