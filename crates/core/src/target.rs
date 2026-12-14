//! Targeting: bots that gang up on the players worth stopping.
//!
//! The base bots only keep their own points low. A targeting bot also likes
//! to see points land on whoever leads the match, whoever did best over the
//! last games, and the master, whose points count double. It uses only what
//! every player sees (the signs beside the names), treats humans and bots
//! alike, and gives up very little of its own score for it.
//!
//! How it shares its attention out is its [`Temper`]: the three rivals at the
//! table want the same amount of trouble, for different players.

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

/// Whom a targeting bot goes after first. Whatever the temper, the weights add
/// up to about the same, so it is a matter of character, not of strength.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub enum Temper {
    /// A bit of everything, the leader first.
    #[default]
    Even,
    /// Hunts whoever leads the match, and little else.
    Hunter,
    /// Pays back whoever gave it the most points in this game.
    Grudge,
    /// Cannot resist the master, whose points count double.
    Trickster,
}

impl Temper {
    pub const ALL: [Temper; 4] = [
        Temper::Even,
        Temper::Hunter,
        Temper::Grudge,
        Temper::Trickster,
    ];

    /// The bot at the `k`-th seat played by a bot, in table order: the three
    /// rivals always sit down in the same order.
    pub fn of_rival(k: usize) -> Temper {
        [Temper::Hunter, Temper::Grudge, Temper::Trickster][k % 3]
    }

    /// What goes before the bot's name, as in `hunter:heuristic`.
    pub fn prefix(self) -> &'static str {
        match self {
            Temper::Even => "target",
            Temper::Hunter => "hunter",
            Temper::Grudge => "grudge",
            Temper::Trickster => "trickster",
        }
    }

    pub fn from_prefix(prefix: &str) -> Option<Temper> {
        Temper::ALL.into_iter().find(|t| t.prefix() == prefix)
    }

    /// How much `view.seat` wants points to land on each seat (0: not at all).
    pub fn weights(self, view: &PlayerView) -> [f64; NUM_PLAYERS] {
        match self {
            Temper::Even => weigh(view, LEADER, ON_FORM, MASTER),
            Temper::Hunter => weigh(view, 1.4, 0.25, 0.1),
            Temper::Trickster => weigh(view, 0.6, 0.25, 0.9),
            Temper::Grudge => match offender(view) {
                Some(seat) => {
                    let mut weights = weigh(view, 0.45, 0.2, 0.1);
                    weights[seat] += 1.0;
                    weights
                }
                None => Temper::Even.weights(view),
            },
        }
    }
}

/// Who put the most points in the tricks `view.seat` took in this game, if one
/// player stands out. Everybody saw those cards being played.
fn offender(view: &PlayerView) -> Option<usize> {
    let contract = view.contract.filter(|c| c.is_trick_game())?;
    let mut given = [0; NUM_PLAYERS];
    for trick in view.tricks.iter().filter(|t| t.winner == view.seat) {
        for (i, &card) in trick.cards.iter().enumerate() {
            given[trick.seat_of(i)] += contract.card_penalty(card);
        }
    }
    given[view.seat] = 0;
    let most = *given.iter().max().expect("4 players");
    let worst: Vec<usize> = (0..NUM_PLAYERS).filter(|&s| given[s] == most).collect();
    (most > 0 && worst.len() == 1).then(|| worst[0])
}

/// The weights of the even temper.
pub fn target_weights(view: &PlayerView) -> [f64; NUM_PLAYERS] {
    Temper::Even.weights(view)
}

fn weigh(view: &PlayerView, leader: f64, on_form: f64, master: f64) -> [f64; NUM_PLAYERS] {
    let mut weights = [0.0; NUM_PLAYERS];
    if view.deals_played >= TARGETS_FROM_DEAL {
        for (points, weight) in [(view.totals, leader), (view.recent_points, on_form)] {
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
    weights[view.master] += master;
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
    temper: Temper,
    name: String,
}

impl<B: Ranked> TargetingBot<B> {
    pub fn new(inner: B, seed: u64) -> TargetingBot<B> {
        TargetingBot::with_temper(inner, Temper::Even, seed)
    }

    pub fn with_temper(inner: B, temper: Temper, seed: u64) -> TargetingBot<B> {
        let name = format!("{}:{}", temper.prefix(), inner.name());
        TargetingBot {
            inner,
            temper,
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
        let weights = self.temper.weights(view);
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
