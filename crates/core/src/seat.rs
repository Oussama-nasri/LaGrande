//! Seats around the table. Play goes clockwise: seat `s` is followed by `s + 1`.

/// A seat index, `0..NUM_PLAYERS`.
pub type Seat = usize;

pub const NUM_PLAYERS: usize = 4;

/// The player to the left of `seat`, who plays next (clockwise).
pub const fn left_of(seat: Seat) -> Seat {
    (seat + 1) % NUM_PLAYERS
}

/// The player to the right of `seat`.
pub const fn right_of(seat: Seat) -> Seat {
    (seat + NUM_PLAYERS - 1) % NUM_PLAYERS
}

/// The dealer for a deal whose master is `master`: the player to the master's right.
pub const fn dealer_for(master: Seat) -> Seat {
    right_of(master)
}
