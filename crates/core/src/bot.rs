//! AI players. A bot sees only a [`PlayerView`], exactly like a human.

use rand::seq::SliceRandom;
use rand::SeedableRng;
use rand_chacha::ChaCha8Rng;

use crate::card::{Card, CardSet, Rank};
use crate::contract::{Contract, MASTER_MULTIPLIER};
use crate::deal::{ladder_position, winning_position, Deal, LADDER_START};
use crate::determinize::sample_hidden_hands;
use crate::game::{Action, Phase, RuleConfig};
use std::sync::Arc;

use crate::guided::{parse_options, GuidedBot};
use crate::ismcts::IsmctsBot;
use crate::nn::{load_shared, NeuralBot, PolicyValueNet};
use crate::seat::NUM_PLAYERS;
use crate::target::{TargetingBot, Temper};
use crate::view::PlayerView;

/// The single interface every AI implements, from random play to neural networks.
pub trait Bot: Send {
    /// Stable identifier including a version, e.g. `"heuristic-v1"`.
    fn name(&self) -> &str;

    /// Picks one of `view.legal`. Only called when it is this seat's turn.
    fn choose(&mut self, view: &PlayerView) -> Action;
}

/// Builds a bot from its name:
///
/// - `random`, `heuristic`, `ismcts`
/// - `ismcts:N`: ISMCTS with N search iterations per card
/// - `nn:PATH`: a trained network (`.lgw` file) playing its policy directly
/// - `target:BOT`: `heuristic`, `ismcts`, `ismcts:N` or `nn:PATH`, also aiming
///   points at the leader, the player on form and the master
/// - `hunter:BOT`, `grudge:BOT`, `trickster:BOT`: the same, with another taste
///   in targets (see [`Temper`])
/// - `guided:N:PATH`: network-guided search with N simulations per move;
///   tuning options go after N, as in `guided:200+c=1.5+rollout=0.3:PATH`
pub fn bot_by_name(name: &str, seed: u64) -> Result<Box<dyn Bot>, String> {
    if let Some((prefix, inner)) = name.split_once(':') {
        if let Some(temper) = Temper::from_prefix(prefix) {
            return targeting_bot_by_name(inner, temper, seed);
        }
    }
    match name.split_once(':') {
        Some(("ismcts", n)) => {
            let iterations: usize = n
                .parse()
                .ok()
                .filter(|&n| n > 0)
                .ok_or_else(|| format!("{name:?}: iterations must be a positive number"))?;
            Ok(Box::new(IsmctsBot::new(seed).with_iterations(iterations)))
        }
        Some(("guided", rest)) => {
            let (spec, path) = rest
                .split_once(':')
                .filter(|(_, p)| !p.is_empty())
                .ok_or_else(|| format!("{name:?}: expected guided:N:PATH"))?;
            let net = load_shared(path).map_err(|e| format!("{path}: {e}"))?;
            Ok(Box::new(guided_bot(net, spec, seed)?))
        }
        Some(("nn", path)) if !path.is_empty() => {
            let net = load_shared(path).map_err(|e| format!("{path}: {e}"))?;
            Ok(Box::new(NeuralBot::new(net, name, seed)))
        }
        _ => match name {
            "random" => Ok(Box::new(RandomBot::new(seed))),
            "heuristic" => Ok(Box::new(HeuristicBot::new(seed))),
            "ismcts" => Ok(Box::new(IsmctsBot::new(seed))),
            _ => Err(format!(
                "unknown bot {name:?}; choose from {}",
                BOT_NAMES.join(", ")
            )),
        },
    }
}

pub const BOT_NAMES: [&str; 10] = [
    "random",
    "heuristic",
    "ismcts",
    "ismcts:N",
    "nn:PATH",
    "guided:N:PATH",
    "target:BOT",
    "hunter:BOT",
    "grudge:BOT",
    "trickster:BOT",
];

/// The targeting version of a bot (see [`crate::target`]).
fn targeting_bot_by_name(name: &str, temper: Temper, seed: u64) -> Result<Box<dyn Bot>, String> {
    match name.split_once(':') {
        None if name == "heuristic" => Ok(Box::new(TargetingBot::with_temper(
            HeuristicBot::new(seed),
            temper,
            seed,
        ))),
        None if name == "ismcts" => Ok(Box::new(IsmctsBot::new(seed).with_temper(temper))),
        Some(("ismcts", n)) => {
            let n = n
                .parse()
                .ok()
                .filter(|&n| n > 0)
                .ok_or_else(|| format!("{name:?}: iterations must be a positive number"))?;
            Ok(Box::new(
                IsmctsBot::new(seed).with_iterations(n).with_temper(temper),
            ))
        }
        Some(("nn", path)) if !path.is_empty() => {
            let net = load_shared(path).map_err(|e| format!("{path}: {e}"))?;
            Ok(Box::new(TargetingBot::with_temper(
                NeuralBot::new(net, name, seed),
                temper,
                seed,
            )))
        }
        _ => Err(format!(
            "{name:?} has no targeting version; use heuristic, ismcts, ismcts:N or nn:PATH"
        )),
    }
}

/// A [`GuidedBot`] from the options part of its name (`N[+c=X][+rollout=Y]`).
pub fn guided_bot(net: Arc<PolicyValueNet>, spec: &str, seed: u64) -> Result<GuidedBot, String> {
    let (simulations, c, rollout) = parse_options(spec)?;
    Ok(GuidedBot::new(net, seed)
        .with_simulations(simulations)
        .with_c_puct(c)
        .with_rollout(rollout))
}

/// Plays a uniformly random legal action. The baseline every bot must beat.
pub struct RandomBot {
    rng: ChaCha8Rng,
}

impl RandomBot {
    pub fn new(seed: u64) -> RandomBot {
        RandomBot {
            rng: ChaCha8Rng::seed_from_u64(seed),
        }
    }
}

impl Bot for RandomBot {
    fn name(&self) -> &str {
        "random-v1"
    }

    fn choose(&mut self, view: &PlayerView) -> Action {
        *view
            .legal
            .choose(&mut self.rng)
            .expect("choose is only called with legal actions")
    }
}

/// Rule-based card play. Chooses the game by simulating deals of the unseen
/// cards with its own hand and picking the game that looks cheapest compared
/// with an average hand.
pub struct HeuristicBot {
    rng: ChaCha8Rng,
    /// Simulated deals per candidate game when choosing.
    pub samples: usize,
}

impl HeuristicBot {
    pub fn new(seed: u64) -> HeuristicBot {
        HeuristicBot {
            rng: ChaCha8Rng::seed_from_u64(seed),
            samples: 24,
        }
    }
}

/// Chooses the next game by simulation: for each game still available, deal the
/// unseen cards at random `samples` times, play each deal out with the
/// heuristic policy and pick the game where this hand does best compared with
/// an average hand. Every game must be played eventually, and an average hand
/// scores a quarter of the game's points (doubled, since the chooser is the
/// master), so that difference is what choosing now saves.
///
/// In a short match the games left out are never played, so there the best
/// game is the one that leaves this player furthest below the others.
pub fn choose_contract_by_simulation(
    view: &PlayerView,
    samples: usize,
    rng: &mut ChaCha8Rng,
) -> Action {
    let candidates: Vec<Contract> = view
        .legal
        .iter()
        .filter_map(|a| match a {
            Action::ChooseContract(c) => Some(*c),
            _ => None,
        })
        .collect();

    // Without a hand to look at, the order does not matter in expectation.
    if view.hand.len() != 8 {
        return Action::ChooseContract(*candidates.choose(rng).expect("a game to choose"));
    }

    let short = view.total_deals < RuleConfig::default().total_deals();
    let mut best = (f64::INFINITY, candidates[0]);
    for &contract in &candidates {
        let mut own_points = 0i64;
        let mut all_points = 0i64;
        for _ in 0..samples {
            let hands = sample_hidden_hands(view, rng);
            let mut deal = Deal::new(contract, view.master, hands);
            play_out_heuristic(&mut deal);
            let points = deal.points();
            own_points += points[view.seat] as i64;
            all_points += points.iter().sum::<i32>() as i64;
        }
        let expected = own_points as f64 / samples as f64;
        let average = if short {
            (all_points - own_points) as f64 / (samples * (NUM_PLAYERS - 1)) as f64
        } else {
            (MASTER_MULTIPLIER * contract.base_total()) as f64 / NUM_PLAYERS as f64
        };
        let cost = expected - average;
        if cost < best.0 {
            best = (cost, contract);
        }
    }
    Action::ChooseContract(best.1)
}

impl Bot for HeuristicBot {
    fn name(&self) -> &str {
        "heuristic-v2"
    }

    fn choose(&mut self, view: &PlayerView) -> Action {
        if view.legal.len() == 1 {
            return view.legal[0];
        }
        if view.phase == Phase::ChoosingContract {
            return choose_contract_by_simulation(view, self.samples, &mut self.rng);
        }
        let contract = view.contract.expect("a game is being played");
        let trick: Vec<Card> = view.current_trick.iter().map(|&(_, c)| c).collect();
        match heuristic_move(contract, view.hand, legal_cards(view), &trick) {
            Some(card) => Action::PlayCard(card),
            None => Action::Pass,
        }
    }
}

/// The cards among `view.legal`.
pub fn legal_cards(view: &PlayerView) -> CardSet {
    view.legal
        .iter()
        .filter_map(|a| match a {
            Action::PlayCard(c) => Some(*c),
            _ => None,
        })
        .collect()
}

/// Plays a deal to the end with [`heuristic_move`] at every seat.
pub fn play_out_heuristic(deal: &mut Deal) {
    while let Some(seat) = deal.to_play() {
        let choice = heuristic_move(
            deal.contract(),
            deal.hand(seat),
            deal.legal_moves(seat),
            deal.current_trick(),
        );
        match choice {
            Some(card) => deal.play(seat, card),
            None => deal.pass(seat),
        }
        .expect("heuristic plays only legal moves");
    }
}

/// The heuristic's move for any game: a card, or `None` to pass (Jack's Ladder
/// with no card that fits). `trick` holds the cards already played this trick.
pub fn heuristic_move(
    contract: Contract,
    hand: CardSet,
    legal: CardSet,
    trick: &[Card],
) -> Option<Card> {
    if legal.is_empty() {
        None
    } else if contract.is_trick_game() {
        Some(heuristic_card(contract, legal, trick))
    } else {
        Some(ladder_card(hand, legal))
    }
}

/// Jack's Ladder: prefer the card that opens the way to more of your own
/// cards, so you are never stuck waiting on others; prefer not to place a
/// Jack (it opens a row in both directions for everyone) unless it helps you.
pub fn ladder_card(hand: CardSet, legal: CardSet) -> Card {
    let opens_for_me = |card: Card| -> usize {
        let pos = ladder_position(card.rank());
        hand.of_suit(card.suit())
            .iter()
            .map(|c| ladder_position(c.rank()))
            .filter(|&p| match pos.cmp(&LADDER_START) {
                std::cmp::Ordering::Less => p < pos,
                std::cmp::Ordering::Greater => p > pos,
                std::cmp::Ordering::Equal => p != pos,
            })
            .count()
    };
    legal
        .iter()
        .max_by_key(|&c| {
            let jack = c.rank() == Rank::Jack;
            (opens_for_me(c), !jack, c.index())
        })
        .expect("at least one legal card")
}

/// Picks a card to avoid points. `trick` holds the cards already played this trick.
///
/// - Leading: the lowest, least dangerous card.
/// - Following: the highest card that still loses the trick; if every card
///   wins, the safest card (and the highest one when playing last, since the
///   trick is lost anyway).
/// - Void in the led suit: throw away the most dangerous card.
pub fn heuristic_card(contract: Contract, legal: CardSet, trick: &[Card]) -> Card {
    let penalty = |c: Card| contract.card_penalty(c);
    let strength = |c: Card| c.rank().strength() as i32;

    if trick.is_empty() {
        return legal
            .iter()
            .min_by_key(|&c| (penalty(c) * 5 + strength(c) * 10, c.index()))
            .expect("at least one legal card");
    }

    let led = trick[0].suit();
    let winning = trick[winning_position(trick)];
    if !legal.of_suit(led).is_empty() {
        let ducks: CardSet = legal.iter().filter(|&c| winning.beats(c)).collect();
        if let Some(card) = ducks.highest() {
            return card;
        }
        let last_to_play = trick.len() == NUM_PLAYERS - 1;
        return if last_to_play {
            legal.iter().min_by_key(|&c| penalty(c) * 100 - strength(c))
        } else {
            legal.iter().min_by_key(|&c| penalty(c) * 100 + strength(c))
        }
        .expect("at least one legal card");
    }

    legal
        .iter()
        .max_by_key(|&c| penalty(c) * 100 + strength(c) * 10)
        .expect("at least one legal card")
}
