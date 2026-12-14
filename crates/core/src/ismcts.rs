//! Information-Set Monte Carlo Tree Search (single-observer ISMCTS).
//!
//! Each iteration:
//! 1. **Determinize:** sample hidden hands consistent with the bot's view.
//! 2. **Select:** walk down one shared tree, choosing among moves that are legal
//!    in this sample with UCB1 (availability-adjusted, so a move that is only
//!    sometimes legal is not penalised).
//! 3. **Expand:** add one untried legal move.
//! 4. **Roll out:** finish the deal with the heuristic policy at every seat.
//! 5. **Back up:** every node is credited from the point of view of the player
//!    who made its move (each player minimises their own points).
//!
//! The tree is shared across samples, so statistics pool over every guess of
//! the hidden cards. The search horizon is the end of the current deal, since
//! play cannot affect other deals. Works for trick games and Jack's Ladder: a
//! move is a card or a pass.

use rand::{Rng, SeedableRng};
use rand_chacha::ChaCha8Rng;

use crate::bot::{choose_contract_by_simulation, play_out_heuristic, Bot};
use crate::card::Card;
use crate::deal::Deal;
use crate::determinize::sample_hidden_hands;
use crate::game::{Action, Phase};
use crate::seat::{Seat, NUM_PLAYERS};
use crate::target::{spite, Temper};
use crate::view::PlayerView;

pub const DEFAULT_ITERATIONS: usize = 1000;
pub const DEFAULT_EXPLORATION: f64 = 0.7;

/// Move codes: 0..32 are cards, 32 is a pass.
const PASS: u8 = 32;
const ROOT: u8 = u8::MAX;

/// Legal move codes for `seat` as a bitmask.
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

/// A uniformly random set bit of `mask` (which must not be empty).
fn random_bit(mask: u64, rng: &mut ChaCha8Rng) -> u8 {
    let mut skip = rng.gen_range(0..mask.count_ones());
    let mut m = mask;
    loop {
        let bit = m.trailing_zeros() as u8;
        if skip == 0 {
            return bit;
        }
        skip -= 1;
        m &= m - 1;
    }
}

struct Node {
    /// The move that led here (`ROOT` at the root).
    code: u8,
    /// The seat that made `code`.
    player: Seat,
    parent: Option<usize>,
    children: Vec<usize>,
    visits: u32,
    /// How often this node's move was legal when its parent was visited.
    available: u32,
    /// Sum of rewards for `player` (minus points, scaled to about [-1, 1]).
    reward: f64,
}

impl Node {
    fn new(code: u8, player: Seat, parent: Option<usize>) -> Node {
        Node {
            code,
            player,
            parent,
            children: Vec::new(),
            visits: 0,
            available: 0,
            reward: 0.0,
        }
    }
}

/// Play by ISMCTS; game choice by simulation (see [`choose_contract_by_simulation`]).
pub struct IsmctsBot {
    rng: ChaCha8Rng,
    iterations: usize,
    exploration: f64,
    contract_samples: usize,
    temper: Option<Temper>,
    name: String,
}

impl IsmctsBot {
    pub fn new(seed: u64) -> IsmctsBot {
        IsmctsBot {
            rng: ChaCha8Rng::seed_from_u64(seed),
            iterations: DEFAULT_ITERATIONS,
            exploration: DEFAULT_EXPLORATION,
            contract_samples: 48,
            temper: None,
            name: format!("ismcts-v2:{DEFAULT_ITERATIONS}"),
        }
    }

    /// Search iterations per move. More is stronger and slower.
    pub fn with_iterations(mut self, iterations: usize) -> IsmctsBot {
        assert!(iterations > 0);
        self.iterations = iterations;
        self.name = format!("ismcts-v2:{iterations}");
        self
    }

    /// Also aim points at the leader, the player on form and the master (see
    /// [`crate::target`]). Set the iterations first.
    pub fn with_temper(mut self, temper: Temper) -> IsmctsBot {
        self.temper = Some(temper);
        self.name = format!("{}:{}", temper.prefix(), self.name);
        self
    }

    /// The UCB1 exploration constant.
    pub fn with_exploration(mut self, exploration: f64) -> IsmctsBot {
        self.exploration = exploration;
        self
    }

    /// Runs the search and returns visit counts per root move, best first.
    pub fn analyse(&mut self, view: &PlayerView) -> Vec<(Action, u32)> {
        self.analyse_with_value(view).0
    }

    /// [`analyse`](Self::analyse), plus the points the searching player
    /// expects to score in this deal (the master's doubling included): the
    /// mean over every simulation, so over hundreds of guesses of the hidden
    /// hands. Training uses it as a far less noisy value target than the one
    /// outcome the deal happens to have.
    pub fn analyse_with_value(&mut self, view: &PlayerView) -> (Vec<(Action, u32)>, f64) {
        let contract = view
            .contract
            .expect("ISMCTS searches play, not game choice");
        let scale = contract.score_scale() as f64;
        let weights = match self.temper {
            Some(temper) => temper.weights(view),
            None => [0.0; NUM_PLAYERS],
        };
        let mut nodes = vec![Node::new(ROOT, view.seat, None)];

        for _ in 0..self.iterations {
            let hands = sample_hidden_hands(view, &mut self.rng);
            let mut deal = Deal::resume(contract, view.master, hands, &view.moves)
                .expect("sampled hands agree with the public history");

            // Selection and expansion.
            let mut current = 0;
            while let Some(seat) = deal.to_play() {
                let legal = legal_codes(&deal, seat);
                let mut tried = 0u64;
                for i in 0..nodes[current].children.len() {
                    let child = nodes[current].children[i];
                    let bit = 1u64 << nodes[child].code;
                    tried |= bit;
                    if legal & bit != 0 {
                        nodes[child].available += 1;
                    }
                }

                let untried = legal & !tried;
                if untried != 0 {
                    let code = random_bit(untried, &mut self.rng);
                    let child = nodes.len();
                    let mut node = Node::new(code, seat, Some(current));
                    node.available = 1;
                    nodes.push(node);
                    nodes[current].children.push(child);
                    apply_code(&mut deal, seat, code);
                    current = child;
                    break;
                }

                let mut best = (f64::NEG_INFINITY, usize::MAX);
                for &child in &nodes[current].children {
                    let n = &nodes[child];
                    if legal & (1u64 << n.code) == 0 {
                        continue;
                    }
                    let visits = n.visits as f64;
                    let score = n.reward / visits
                        + self.exploration * ((n.available as f64).ln() / visits).sqrt();
                    if score > best.0 {
                        best = (score, child);
                    }
                }
                let child = best.1;
                apply_code(&mut deal, seat, nodes[child].code);
                current = child;
            }

            // Rollout.
            play_out_heuristic(&mut deal);
            let points = deal.points();
            let bonus = spite(points, &weights) / scale;

            // Backpropagation.
            let mut node = Some(current);
            while let Some(i) = node {
                let n = &mut nodes[i];
                n.visits += 1;
                n.reward -= points[n.player] as f64 / scale;
                // The other players are assumed to look after themselves.
                if n.player == view.seat && i != 0 {
                    n.reward += bonus;
                }
                node = n.parent;
            }
        }

        // The root is credited for the searching player, in -points / scale.
        let expected = -nodes[0].reward / nodes[0].visits as f64 * scale;
        let mut result: Vec<(u8, u32)> = nodes[0]
            .children
            .iter()
            .map(|&c| (nodes[c].code, nodes[c].visits))
            .collect();
        result.sort_by(|a, b| b.1.cmp(&a.1).then(a.0.cmp(&b.0)));
        let visits = result
            .into_iter()
            .map(|(code, n)| (code_to_action(code), n))
            .collect();
        (visits, expected)
    }
}

impl Bot for IsmctsBot {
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
