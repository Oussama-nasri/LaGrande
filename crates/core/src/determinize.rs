//! Guessing the hidden hands ("determinization").
//!
//! Search-based AI cannot see the other hands, so it repeatedly samples a full
//! deal that agrees with everything the player has seen: its own hand, the
//! cards already played, how many cards each player holds, and the cards each
//! player has shown not to hold (a suit they failed to follow, or the cards that
//! fitted when they passed in Jack's Ladder). It then plans on each sample as if the cards
//! were face up and combines the results.

use rand::seq::SliceRandom;
use rand::Rng;

use crate::card::{Card, CardSet};
use crate::seat::{Seat, NUM_PLAYERS};
use crate::view::PlayerView;

/// Plain shuffles tried before falling back to the constrained sampler. Plain
/// shuffles are exactly uniform, so they are preferred when voids allow it.
const REJECTION_TRIES: usize = 12;
const GREEDY_TRIES: usize = 32;

/// Samples every seat's current hand, consistent with `view`.
///
/// Panics only if no consistent deal exists, which cannot happen for a view
/// produced by a real match.
pub fn sample_hidden_hands<R: Rng + ?Sized>(
    view: &PlayerView,
    rng: &mut R,
) -> [CardSet; NUM_PLAYERS] {
    let me = view.seat;
    let absent = view.known_absent();
    let mut unseen: Vec<Card> = view.unseen_cards().iter().collect();
    let mut need = [0usize; NUM_PLAYERS];
    for seat in 0..NUM_PLAYERS {
        if seat != me {
            need[seat] = view.hand_sizes[seat] as usize;
        }
    }
    debug_assert_eq!(need.iter().sum::<usize>(), unseen.len());

    let allowed = |seat: Seat, card: Card| !absent[seat].contains(card);
    let mut hands = [CardSet::EMPTY; NUM_PLAYERS];
    hands[me] = view.hand;

    // 1. Uniform: shuffle, deal in order, accept if nothing known is contradicted.
    for _ in 0..REJECTION_TRIES {
        unseen.shuffle(rng);
        let mut cards = unseen.iter().copied();
        let mut ok = true;
        let mut sample = hands;
        'deal: for seat in 0..NUM_PLAYERS {
            for _ in 0..need[seat] {
                let card = cards.next().expect("sizes match");
                if !allowed(seat, card) {
                    ok = false;
                    break 'deal;
                }
                sample[seat].insert(card);
            }
        }
        if ok {
            return sample;
        }
    }

    // 2. Most-constrained card first, random seat weighted by free space.
    let eligible = |card: Card| {
        (0..NUM_PLAYERS)
            .filter(|&s| need[s] > 0 && allowed(s, card))
            .count()
    };
    for _ in 0..GREEDY_TRIES {
        unseen.shuffle(rng);
        unseen.sort_by_key(|&c| eligible(c));
        let mut space = need;
        let mut sample = hands;
        let mut ok = true;
        for &card in &unseen {
            let total: usize = (0..NUM_PLAYERS)
                .filter(|&s| allowed(s, card))
                .map(|s| space[s])
                .sum();
            if total == 0 {
                ok = false;
                break;
            }
            let mut pick = rng.gen_range(0..total);
            let seat = (0..NUM_PLAYERS)
                .filter(|&s| allowed(s, card))
                .find(|&s| {
                    if pick < space[s] {
                        true
                    } else {
                        pick -= space[s];
                        false
                    }
                })
                .expect("pick is below the total");
            space[seat] -= 1;
            sample[seat].insert(card);
        }
        if ok {
            return sample;
        }
    }

    // 3. Exhaustive backtracking: always finds a deal when one exists.
    unseen.sort_by_key(|&c| eligible(c));
    let mut space = need;
    let mut sample = hands;
    assert!(
        backtrack(&unseen, &mut space, &mut sample, &allowed),
        "no deal is consistent with this view"
    );
    sample
}

fn backtrack(
    cards: &[Card],
    space: &mut [usize; NUM_PLAYERS],
    hands: &mut [CardSet; NUM_PLAYERS],
    allowed: &dyn Fn(Seat, Card) -> bool,
) -> bool {
    let Some((&card, rest)) = cards.split_first() else {
        return true;
    };
    for seat in 0..NUM_PLAYERS {
        if space[seat] > 0 && allowed(seat, card) {
            space[seat] -= 1;
            hands[seat].insert(card);
            if backtrack(rest, space, hands, allowed) {
                return true;
            }
            hands[seat].remove(card);
            space[seat] += 1;
        }
    }
    false
}
