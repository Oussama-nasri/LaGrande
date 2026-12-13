//! Network-guided ISMCTS: the search of [`crate::ismcts`], steered by a
//! trained [`PolicyValueNet`].
//!
//! Each simulation guesses the hidden hands and walks down one shared tree, as
//! plain ISMCTS does. Two things change:
//!
//! - **Priors (PUCT).** When the search first reaches a position, the network's
//!   policy for the player to move ranks the moves. Selection then favours moves
//!   the network likes and that the search has tried little:
//!   `Q + c · P · √available / (1 + visits)`. Plain ISMCTS gives every move an
//!   equal share, which wastes most of a small budget on hopeless cards.
//! - **Leaf values.** Instead of playing the deal out with the heuristic, the
//!   value head predicts every player's points from the new position, in one
//!   batched pass over the four players' views. A rollout can still be blended
//!   in ([`GuidedBot::with_rollout`]).
//!
//! Positions inside the tree belong to other players, so each is evaluated from
//! that player's own view of the guessed deal: their hand, plus what everyone
//! saw. The network never sees cards its player could not.

use std::sync::Arc;

use rand::SeedableRng;
use rand_chacha::ChaCha8Rng;

use crate::bot::{choose_contract_by_simulation, play_out_heuristic, Bot};
use crate::card::Card;
use crate::contract::Contract;
use crate::deal::Deal;
use crate::determinize::sample_hidden_hands;
use crate::encode::{encode, PASS_INDEX, POINT_SCALE};
use crate::game::{Action, Phase};
use crate::nn::PolicyValueNet;
use crate::seat::{Seat, NUM_PLAYERS};
use crate::view::PlayerView;

pub const DEFAULT_SIMULATIONS: usize = 200;
pub const DEFAULT_C_PUCT: f64 = 1.5;

const PASS: u8 = 32;
const ROOT: u8 = u8::MAX;

fn legal_codes(deal: &Deal, seat: Seat) -> u64 {
    let cards = deal.legal_moves(seat).bits() as u64;
    if deal.may_pass(seat) {
        cards | 1 << PASS
    } else {
        cards
    }
}

fn apply_code(deal: &mut Deal, seat: Seat, code: u8) {
    if code == PASS {
        deal.pass(seat).expect("legal pass");
    } else {
        deal.play(seat, Card::from_index(code as usize))
            .expect("legal card");
    }
}

fn code_to_action(code: u8) -> Action {
    if code == PASS {
        Action::Pass
    } else {
        Action::PlayCard(Card::from_index(code as usize))
    }
}

/// The network's action index for a move code.
fn action_slot(code: u8) -> usize {
    if code == PASS {
        PASS_INDEX
    } else {
        code as usize
    }
}

fn bits(mask: u64) -> impl Iterator<Item = u8> {
    let mut m = mask;
    std::iter::from_fn(move || {
        (m != 0).then(|| {
            let bit = m.trailing_zeros() as u8;
            m &= m - 1;
            bit
        })
    })
}

/// What `seat` would see in the guessed `deal`, with the match context of
/// `base` (the searching bot's real view). Mirrors [`crate::Match::view`].
pub fn view_in_deal(base: &PlayerView, deal: &Deal, seat: Seat) -> PlayerView {
    let mut hand_sizes = [0u32; NUM_PLAYERS];
    for (s, size) in hand_sizes.iter_mut().enumerate() {
        *size = deal.hand(s).len();
    }
    let mut tricks_won = [0u32; NUM_PLAYERS];
    deal.tricks().iter().for_each(|t| tricks_won[t.winner] += 1);
    let mut legal: Vec<Action> = deal.legal_moves(seat).iter().map(Action::PlayCard).collect();
    if deal.may_pass(seat) {
        legal.push(Action::Pass);
    }
    PlayerView {
        seat,
        phase: Phase::Playing,
        master: base.master,
        dealer: base.dealer,
        masters_completed: base.masters_completed,
        deals_played: base.deals_played,
        total_deals: base.total_deals,
        remaining: base.remaining,
        contract: Some(deal.contract()),
        hand: deal.hand(seat),
        hand_sizes,
        to_play: deal.to_play(),
        leader: deal.contract().is_trick_game().then(|| deal.leader()),
        current_trick: deal.current_trick_plays(),
        tricks: deal.tricks().to_vec(),
        taken: deal.taken(),
        tricks_won,
        table: deal.table(),
        finished: deal.finish_order().to_vec(),
        moves: deal.moves().to_vec(),
        deal_points: deal.points(),
        totals: base.totals,
        recent_points: base.recent_points,
        legal,
    }
}

struct Node {
    code: u8,
    player: Seat,
    parent: Option<usize>,
    children: Vec<usize>,
    /// The network has ranked this position's moves.
    expanded: bool,
    visits: u32,
    available: u32,
    /// Sum of rewards for `player` (minus points, scaled to about [-1, 1]).
    reward: f64,
    /// The network's probability for this move, when it was ranked.
    prior: f32,
}

impl Node {
    fn new(code: u8, player: Seat, parent: Option<usize>, prior: f32) -> Node {
        Node {
            code,
            player,
            parent,
            children: Vec::new(),
            expanded: false,
            visits: 0,
            available: 0,
            reward: 0.0,
            prior,
        }
    }
}

/// Plays by network-guided ISMCTS; game choice by simulation, as [`crate::ismcts::IsmctsBot`].
pub struct GuidedBot {
    net: Arc<PolicyValueNet>,
    rng: ChaCha8Rng,
    simulations: usize,
    c_puct: f64,
    /// Weight of a heuristic rollout in a leaf's value: 0 trusts the network alone.
    rollout: f64,
    contract_samples: usize,
    name: String,
}

impl GuidedBot {
    pub fn new(net: Arc<PolicyValueNet>, seed: u64) -> GuidedBot {
        let mut bot = GuidedBot {
            net,
            rng: ChaCha8Rng::seed_from_u64(seed),
            simulations: DEFAULT_SIMULATIONS,
            c_puct: DEFAULT_C_PUCT,
            rollout: 0.0,
            contract_samples: 48,
            name: String::new(),
        };
        bot.rename();
        bot
    }

    fn rename(&mut self) {
        self.name = format!("guided-v1:{}", self.simulations);
    }

    /// Simulations per move. Each costs about one batched network pass.
    pub fn with_simulations(mut self, simulations: usize) -> GuidedBot {
        assert!(simulations > 0);
        self.simulations = simulations;
        self.rename();
        self
    }

    /// The PUCT exploration constant.
    pub fn with_c_puct(mut self, c: f64) -> GuidedBot {
        self.c_puct = c;
        self
    }

    /// Blends a heuristic rollout into each leaf value: 0 is the network
    /// alone, 1 the rollout alone (as plain ISMCTS).
    pub fn with_rollout(mut self, weight: f64) -> GuidedBot {
        self.rollout = weight.clamp(0.0, 1.0);
        self
    }

    /// Softmax of the network's policy over the legal `codes` of `seat`.
    fn priors(logits: &[f32], codes: u64) -> Vec<(u8, f32)> {
        let max = bits(codes)
            .map(|c| logits[action_slot(c)])
            .fold(f32::NEG_INFINITY, f32::max);
        let exps: Vec<(u8, f32)> = bits(codes)
            .map(|c| (c, (logits[action_slot(c)] - max).exp()))
            .collect();
        let sum: f32 = exps.iter().map(|e| e.1).sum();
        exps.into_iter().map(|(c, e)| (c, e / sum)).collect()
    }

    /// Runs the search and returns visit counts per root move, best first.
    pub fn analyse(&mut self, view: &PlayerView) -> Vec<(Action, u32)> {
        let contract = view
            .contract
            .expect("the search plays cards, not game choice");
        let scale = contract.score_scale() as f64;
        let mut nodes = vec![Node::new(ROOT, view.seat, None, 1.0)];

        for _ in 0..self.simulations {
            let hands = sample_hidden_hands(view, &mut self.rng);
            let mut deal = Deal::resume(contract, view.master, hands, &view.moves)
                .expect("sampled hands agree with the public history");

            let mut current = 0;
            let points: [f64; NUM_PLAYERS] = loop {
                let Some(seat) = deal.to_play() else {
                    break deal.points().map(f64::from);
                };
                let legal = legal_codes(&deal, seat);
                let mut have = 0u64;
                for i in 0..nodes[current].children.len() {
                    let child = nodes[current].children[i];
                    let bit = 1u64 << nodes[child].code;
                    have |= bit;
                    if legal & bit != 0 {
                        nodes[child].available += 1;
                    }
                }

                let missing = legal & !have;
                if !nodes[current].expanded {
                    // A new position: rank its moves and value it for everyone at once.
                    let obs: Vec<Vec<f32>> = (0..NUM_PLAYERS)
                        .map(|s| encode(&view_in_deal(view, &deal, s)))
                        .collect();
                    let evals = self.net.forward_batch(&obs);
                    for (code, p) in Self::priors(&evals[seat].0, missing) {
                        let child = nodes.len();
                        let mut node = Node::new(code, seat, Some(current), p);
                        node.available = 1;
                        nodes.push(node);
                        nodes[current].children.push(child);
                    }
                    nodes[current].expanded = true;

                    // The network's guess, kept within the points still possible:
                    // a near-zero guess must not beat a real zero by going negative.
                    let now = deal.points();
                    let mut values = [0.0; NUM_PLAYERS];
                    for (s, v) in values.iter_mut().enumerate() {
                        let guess = evals[s].1 as f64 * POINT_SCALE as f64;
                        let (low, high) = match contract {
                            // A sweep pays -320 (-640 for the master) whatever was taken.
                            Contract::LaGrande => (-scale, scale),
                            c if c.is_trick_game() => (now[s] as f64, scale),
                            _ => (-scale, 0.0),
                        };
                        *v = guess.clamp(low, high);
                    }
                    if self.rollout > 0.0 {
                        let mut rollout = deal.clone();
                        play_out_heuristic(&mut rollout);
                        let real = rollout.points();
                        for s in 0..NUM_PLAYERS {
                            values[s] += self.rollout * (real[s] as f64 - values[s]);
                        }
                    }
                    break values;
                }
                if missing != 0 {
                    // Moves this guess allows that earlier guesses did not.
                    let (logits, _) = self.net.forward(&encode(&view_in_deal(view, &deal, seat)));
                    for (code, p) in Self::priors(&logits, missing) {
                        let child = nodes.len();
                        let mut node = Node::new(code, seat, Some(current), p);
                        node.available = 1;
                        nodes.push(node);
                        nodes[current].children.push(child);
                    }
                }

                // PUCT over the moves legal in this guess.
                let options = || {
                    nodes[current]
                        .children
                        .iter()
                        .copied()
                        .filter(|&c| legal & (1u64 << nodes[c].code) != 0)
                };
                let prior_sum: f64 = options().map(|c| nodes[c].prior as f64).sum::<f64>().max(1e-9);
                let (q_sum, q_n) = options()
                    .filter(|&c| nodes[c].visits > 0)
                    .fold((0.0, 0u32), |(s, n), c| (s + nodes[c].reward / nodes[c].visits as f64, n + 1));
                // Untried moves start at the mean of their tried siblings.
                let fpu = if q_n > 0 { q_sum / q_n as f64 } else { 0.0 };
                let mut best = (f64::NEG_INFINITY, usize::MAX);
                for c in options() {
                    let n = &nodes[c];
                    let q = if n.visits > 0 { n.reward / n.visits as f64 } else { fpu };
                    let u = self.c_puct * (n.prior as f64 / prior_sum) * (n.available as f64).sqrt()
                        / (1.0 + n.visits as f64);
                    if q + u > best.0 {
                        best = (q + u, c);
                    }
                }
                let child = best.1;
                apply_code(&mut deal, seat, nodes[child].code);
                current = child;
            };

            let mut node = Some(current);
            while let Some(i) = node {
                let n = &mut nodes[i];
                n.visits += 1;
                n.reward -= points[n.player] / scale;
                node = n.parent;
            }
        }

        let mut result: Vec<(u8, u32, f32)> = nodes[0]
            .children
            .iter()
            .map(|&c| (nodes[c].code, nodes[c].visits, nodes[c].prior))
            .collect();
        // Most visits first; the network's preference breaks ties.
        result.sort_by(|a, b| b.1.cmp(&a.1).then(b.2.total_cmp(&a.2)));
        result
            .into_iter()
            .map(|(code, n, _)| (code_to_action(code), n))
            .collect()
    }
}

impl Bot for GuidedBot {
    fn name(&self) -> &str {
        &self.name
    }

    fn choose(&mut self, view: &PlayerView) -> Action {
        if view.legal.len() == 1 {
            return view.legal[0];
        }
        if view.phase == Phase::ChoosingContract {
            return choose_contract_by_simulation(view, self.contract_samples, &mut self.rng);
        }
        self.analyse(view)
            .into_iter()
            .map(|(action, _)| action)
            .find(|a| view.legal.contains(a))
            .expect("the root has a child for every legal move")
    }
}

/// Parses `N[+c=X][+rollout=Y]`, the options part of a `guided:` bot name.
pub fn parse_options(spec: &str) -> Result<(usize, f64, f64), String> {
    let mut parts = spec.split('+');
    let simulations: usize = parts
        .next()
        .and_then(|n| n.parse().ok())
        .filter(|&n| n > 0)
        .ok_or_else(|| format!("{spec:?}: simulations must be a positive number"))?;
    let (mut c, mut rollout) = (DEFAULT_C_PUCT, 0.0);
    for part in parts {
        let (key, value) = part
            .split_once('=')
            .ok_or_else(|| format!("{part:?}: expected key=value"))?;
        let value: f64 = value.parse().map_err(|e| format!("{part:?}: {e}"))?;
        match key {
            "c" => c = value,
            "rollout" => rollout = value,
            _ => return Err(format!("{key:?}: unknown option (c, rollout)")),
        }
    }
    Ok((simulations, c, rollout))
}
