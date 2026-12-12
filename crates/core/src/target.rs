//! Targeting: bots that gang up on the players worth stopping.
//!
//! The base bots only keep their own points low. A targeting bot also likes
//! to see points land on whoever leads the match, whoever did best over the
//! last games, and the master, whose points count double. It uses only what
//! every player sees (the signs beside the names), treats humans and bots
//! alike, and gives up very little of its own score for it.

use rand::SeedableRng;
use rand_chacha::ChaCha8Rng;

use crate::bot::{play_out_heuristic, Bot};
use crate::deal::Deal;
use crate::determinize::sample_hidden_hands;
use crate::game::{Action, Phase};
use crate::nn::NeuralBot;
use crate::seat::NUM_PLAYERS;
use crate::view::PlayerView;

/// The leader and the player on form count from the third game on, when their
/// signs appear.
pub const TARGETS_FROM_DEAL: usize = 2;

/// How many of its own points a bot would give up for one point on a target
/// of weight 1.
pub const SPITE: f64 = 0.5;

const LEADER: f64 = 1.0;
const ON_FORM: f64 = 0.5;
const MASTER: f64 = 0.25;

/// How much `view.seat` wants points to land on each seat (0: not at all).
pub fn target_weights(view: &PlayerView) -> [f64; NUM_PLAYERS] {
    let mut weights = [0.0; NUM_PLAYERS];
    if view.deals_played >= TARGETS_FROM_DEAL {
        for (points, weight) in [(view.totals, LEADER), (view.recent_points, ON_FORM)] {
            let best = *points.iter().min().expect("4 players");
            let tied = points.iter().filter(|&&p| p == best).count();
            // Like the signs: shared by two at most, else nobody stands out.
            if tied <= 2 {
                for seat in (0..NUM_PLAYERS).filter(|&s| points[s] == best) {
                    weights[seat] += weight;
                }
            }
        }
    }
    weights[view.master] += MASTER;
    weights[view.seat] = 0.0;
    weights
}

/// What the points that landed on the targets are worth to the bot, in its own
/// points.
pub fn spite(points: [i32; NUM_PLAYERS], weights: &[f64; NUM_PLAYERS]) -> f64 {
    let on_targets: f64 = points.iter().zip(weights).map(|(&p, w)| p as f64 * w).sum();
    SPITE * on_targets
}

/// A bot whose preferences among its moves are known.
pub trait Ranked: Bot {
    /// Whether `action` is nearly as good as `best`, its own choice.
    fn close_to_best(&self, view: &PlayerView, best: Action, action: Action) -> bool;
}

impl Ranked for crate::bot::HeuristicBot {
    fn close_to_best(&self, _: &PlayerView, _: Action, _: Action) -> bool {
        true
    }
}

impl Ranked for NeuralBot {
    fn close_to_best(&self, view: &PlayerView, best: Action, action: Action) -> bool {
        let (probs, _) = self.evaluate(view);
        let p = |a: Action| probs[crate::encode::action_index(a)];
        p(action) >= CLOSE * p(best)
    }
}

/// A move this likely, relative to the network's favourite, is close to it.
const CLOSE: f32 = 0.5;

/// Guesses of the hidden hands compared per move.
const WORLDS: usize = 40;

/// A change of move must be worth this many of the bot's own points: smaller
/// differences are mostly luck of the guesses.
const MIN_GAIN: f64 = 0.5;

/// Moves within this many of the bot's own points are equally good for it.
const EVEN: f64 = 2.0;

/// Plays like `inner`, unless another move that is nearly as good clearly
/// puts more points on a target. Both moves are played out over the same
/// guesses of the hidden hands to tell.
pub struct TargetingBot<B> {
    inner: B,
    rng: ChaCha8Rng,
    name: String,
}

impl<B: Ranked> TargetingBot<B> {
    pub fn new(inner: B, seed: u64) -> TargetingBot<B> {
        let name = format!("target:{}", inner.name());
        TargetingBot {
            inner,
            rng: ChaCha8Rng::seed_from_u64(seed ^ 0x7A26_E7ED),
            name,
        }
    }
}

impl<B: Ranked> Bot for TargetingBot<B> {
    fn name(&self) -> &str {
        &self.name
    }

    fn choose(&mut self, view: &PlayerView) -> Action {
        let best = self.inner.choose(view);
        let weights = target_weights(view);
        if view.phase != Phase::Playing || view.legal.len() == 1 || weights == [0.0; NUM_PLAYERS] {
            return best;
        }
        let mut moves = vec![best];
        for &a in &view.legal {
            if a != best && self.inner.close_to_best(view, best, a) {
                moves.push(a);
            }
        }
        if moves.len() == 1 {
            return best;
        }

        let contract = view.contract.expect("a game is being played");
        let mut own = vec![0.0; moves.len()];
        let mut harm = vec![0.0; moves.len()];
        for _ in 0..WORLDS {
            let hands = sample_hidden_hands(view, &mut self.rng);
            let start = Deal::resume(contract, view.master, hands, &view.moves)
                .expect("sampled hands agree with the public history");
            for (i, &action) in moves.iter().enumerate() {
                let mut deal = start.clone();
                match action {
                    Action::PlayCard(card) => deal.play(view.seat, card),
                    _ => deal.pass(view.seat),
                }
                .expect("legal move");
                play_out_heuristic(&mut deal);
                let points = deal.points();
                own[i] += points[view.seat] as f64 / WORLDS as f64;
                harm[i] += spite(points, &weights) / WORLDS as f64;
            }
        }

        // Only the targets can justify a change. Moves that look clearly
        // better for the bot itself are left alone too: spotting those is the
        // difficulty level's business, and targeting must not change it.
        let mut choice = (MIN_GAIN, best);
        for i in 1..moves.len() {
            let cost = own[i] - own[0];
            let gain = harm[i] - harm[0] - cost.max(0.0);
            if cost > -EVEN && gain > choice.0 {
                choice = (gain, moves[i]);
            }
        }
        choice.1
    }
}
