//! Fixed-size numeric encoding of a [`PlayerView`] for neural networks.
//!
//! Training (through `lagrande-train`) and inference (on the server or in the
//! browser) both call these functions, so features can never drift apart.
//! Seats are encoded **relative to the viewer**: slot 0 is "me", slot 1 the
//! player on my left, and so on. One network then works from any seat.
//!
//! Changing the layout breaks trained models and data: bump [`ENCODING_VERSION`].

use crate::card::{Card, CardSet};
use crate::contract::Contract;
use crate::game::{Action, Phase};
use crate::seat::{Seat, NUM_PLAYERS};
use crate::view::PlayerView;

/// v2: Jack's Ladder (table, passes, finished players), the pass action, and
/// known-absent cards instead of suit voids.
pub const ENCODING_VERSION: u32 = 2;

/// Points are divided by this to keep features and value targets near [-1, 2].
pub const POINT_SCALE: f32 = 320.0;

/// Length of [`encode`]'s output.
pub const OBS_SIZE: usize = 32 // my hand
    + 32 // cards already played (completed tricks, or the Jack's Ladder table)
    + NUM_PLAYERS * 32 // current trick, per relative seat
    + NUM_PLAYERS * 32 // cards collected, per relative seat
    + NUM_PLAYERS * 32 // cards each relative seat is known not to hold
    + Contract::COUNT // contract being played (one-hot)
    + Contract::COUNT // contracts the master has left
    + NUM_PLAYERS // master (relative, one-hot)
    + NUM_PLAYERS // leader of current trick (relative, one-hot)
    + 1 // choosing-contract flag
    + 1 // completed tricks / 8
    + NUM_PLAYERS // hand sizes (relative) / 8
    + NUM_PLAYERS // Jack's Ladder: finished (relative)
    + NUM_PLAYERS // deal points (relative) / POINT_SCALE
    + NUM_PLAYERS; // match totals relative to the mean / (2 * POINT_SCALE)

/// Action indices: 32 cards, then 8 game choices, then pass.
pub const ACTION_SIZE: usize = 32 + Contract::COUNT + 1;
pub const PASS_INDEX: usize = ACTION_SIZE - 1;

pub fn action_index(action: Action) -> usize {
    match action {
        Action::PlayCard(card) => card.index(),
        Action::ChooseContract(contract) => 32 + contract.index(),
        Action::Pass => PASS_INDEX,
    }
}

pub fn action_from_index(index: usize) -> Action {
    assert!(index < ACTION_SIZE, "action index {index} out of range");
    match index {
        i if i < 32 => Action::PlayCard(Card::from_index(i)),
        PASS_INDEX => Action::Pass,
        i => Action::ChooseContract(Contract::from_index(i - 32)),
    }
}

/// `mask[i]` is true when action `i` is legal for the viewer right now.
pub fn legal_mask(view: &PlayerView) -> [bool; ACTION_SIZE] {
    let mut mask = [false; ACTION_SIZE];
    for &action in &view.legal {
        mask[action_index(action)] = true;
    }
    mask
}

fn push_set(out: &mut Vec<f32>, set: CardSet) {
    let bits = set.bits();
    out.extend((0..32).map(|i| ((bits >> i) & 1) as f32));
}

fn push_one_hot(out: &mut Vec<f32>, len: usize, index: Option<usize>) {
    out.extend((0..len).map(|i| if Some(i) == index { 1.0 } else { 0.0 }));
}

pub fn encode(view: &PlayerView) -> Vec<f32> {
    let me = view.seat;
    let absolute = |relative: usize| -> Seat { (me + relative) % NUM_PLAYERS };
    let relative = |seat: Seat| -> usize { (seat + NUM_PLAYERS - me) % NUM_PLAYERS };

    let mut out = Vec::with_capacity(OBS_SIZE);
    push_set(&mut out, view.hand);

    let completed: CardSet = view
        .tricks
        .iter()
        .flat_map(|t| t.cards.iter().copied())
        .collect();
    push_set(&mut out, completed.union(view.table));

    let mut current = [CardSet::EMPTY; NUM_PLAYERS];
    for &(seat, card) in &view.current_trick {
        current[relative(seat)].insert(card);
    }
    for set in current {
        push_set(&mut out, set);
    }

    for r in 0..NUM_PLAYERS {
        push_set(&mut out, view.taken[absolute(r)]);
    }

    let absent = view.known_absent();
    for r in 0..NUM_PLAYERS {
        push_set(&mut out, absent[absolute(r)]);
    }

    push_one_hot(
        &mut out,
        Contract::COUNT,
        view.contract.map(Contract::index),
    );
    out.extend(
        Contract::ALL
            .iter()
            .map(|&c| if view.remaining.contains(c) { 1.0 } else { 0.0 }),
    );
    push_one_hot(&mut out, NUM_PLAYERS, Some(relative(view.master)));
    push_one_hot(&mut out, NUM_PLAYERS, view.leader.map(relative));
    out.push(if view.phase == Phase::ChoosingContract {
        1.0
    } else {
        0.0
    });
    out.push(view.tricks.len() as f32 / 8.0);

    for r in 0..NUM_PLAYERS {
        out.push(view.hand_sizes[absolute(r)] as f32 / 8.0);
    }
    for r in 0..NUM_PLAYERS {
        out.push(if view.finished.contains(&absolute(r)) {
            1.0
        } else {
            0.0
        });
    }
    for r in 0..NUM_PLAYERS {
        out.push(view.deal_points[absolute(r)] as f32 / POINT_SCALE);
    }
    let mean = view.totals.iter().sum::<i32>() as f32 / NUM_PLAYERS as f32;
    for r in 0..NUM_PLAYERS {
        out.push((view.totals[absolute(r)] as f32 - mean) / (2.0 * POINT_SCALE));
    }

    debug_assert_eq!(out.len(), OBS_SIZE);
    out
}
