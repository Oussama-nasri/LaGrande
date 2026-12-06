//! The draw for the first master: every player draws a card from a shuffled
//! deck, and the highest card (in trick order, A 10 K Q J 9 8 7) becomes the
//! first master. Suits do not count: players tied on the highest rank draw
//! again, from the cards left in the deck, until one is highest.

use rand::seq::SliceRandom;
use rand::SeedableRng;
use rand_chacha::ChaCha8Rng;
use serde::{Deserialize, Serialize};

use crate::card::{full_deck, Card};
use crate::seat::{Seat, NUM_PLAYERS};

/// The whole draw: one entry per round, each seat's card (or `None` for seats
/// that sat a round out), and who won.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct Draw {
    pub rounds: Vec<[Option<Card>; NUM_PLAYERS]>,
    pub master: Seat,
}

/// Runs the draw, determined by `seed`.
pub fn draw_for_master(seed: u64) -> Draw {
    let mut rng = ChaCha8Rng::seed_from_u64(seed ^ 0x6472_6177);
    let mut deck = full_deck();
    deck.shuffle(&mut rng);
    let mut drawing: Vec<Seat> = (0..NUM_PLAYERS).collect();
    let mut rounds = Vec::new();
    loop {
        // At most four cards a round, and each round at least one player
        // drops out, so 32 cards are always enough.
        let mut round = [None; NUM_PLAYERS];
        for &seat in &drawing {
            round[seat] = deck.pop();
        }
        let best = drawing
            .iter()
            .filter_map(|&s| round[s])
            .map(|c| c.rank().strength())
            .max()
            .expect("someone drew a card");
        drawing.retain(|&s| round[s].map(|c| c.rank().strength()) == Some(best));
        rounds.push(round);
        if drawing.len() == 1 {
            return Draw {
                rounds,
                master: drawing[0],
            };
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_highest_card_wins_and_ties_draw_again() {
        let mut saw_tie = false;
        for seed in 0..500 {
            let draw = draw_for_master(seed);
            assert_eq!(draw, draw_for_master(seed), "the draw is deterministic");
            let mut alive: Vec<Seat> = (0..NUM_PLAYERS).collect();
            for (i, round) in draw.rounds.iter().enumerate() {
                for (s, card) in round.iter().enumerate() {
                    assert_eq!(
                        card.is_some(),
                        alive.contains(&s),
                        "only tied players draw again"
                    );
                }
                let best = alive
                    .iter()
                    .map(|&s| round[s].unwrap().rank().strength())
                    .max()
                    .unwrap();
                alive.retain(|&s| round[s].unwrap().rank().strength() == best);
                if i + 1 < draw.rounds.len() {
                    assert!(alive.len() > 1);
                    saw_tie = true;
                }
            }
            assert_eq!(alive, vec![draw.master]);
            let cards: Vec<Card> = draw.rounds.iter().flatten().flatten().copied().collect();
            let mut unique = cards.clone();
            unique.sort_by_key(|c| c.index());
            unique.dedup();
            assert_eq!(unique.len(), cards.len(), "no card is drawn twice");
        }
        assert!(saw_tie, "some seeds need a redraw");
    }
}
