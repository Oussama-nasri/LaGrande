//! One small game ("deal"): either 8 tricks under a trick contract, or a round
//! of Jack's Ladder.

use std::fmt;

use rand::seq::SliceRandom;
use rand::Rng;
use serde::{Deserialize, Serialize};

use crate::card::{full_deck, Card, CardSet, Rank, Suit};
use crate::contract::{Contract, LADDER_POINTS, MASTER_MULTIPLIER, SWEEP_POINTS};
use crate::seat::{left_of, Seat, NUM_PLAYERS};

pub const TRICKS_PER_DEAL: usize = 8;
pub const CARDS_PER_HAND: usize = 8;
/// The dealer hands out cards in packets of this size.
pub const DEAL_PACKET: usize = 4;

/// One move in a deal: a card, or `None` for a pass (Jack's Ladder only).
pub type Move = (Seat, Option<Card>);

/// A completed trick. `cards[i]` was played by `(leader + i) % 4`.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct TrickRecord {
    pub leader: Seat,
    pub cards: Vec<Card>,
    pub winner: Seat,
    /// Points the winner received, the master's doubling included.
    pub points: i32,
}

impl TrickRecord {
    pub fn seat_of(&self, position: usize) -> Seat {
        (self.leader + position) % NUM_PLAYERS
    }

    pub fn card_set(&self) -> CardSet {
        self.cards.iter().copied().collect()
    }

    /// `(seat, card)` pairs in play order.
    pub fn plays(&self) -> impl Iterator<Item = (Seat, Card)> + '_ {
        self.cards
            .iter()
            .enumerate()
            .map(|(i, &c)| (self.seat_of(i), c))
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "error", rename_all = "snake_case")]
pub enum PlayError {
    DealFinished,
    NotYourTurn {
        expected: Seat,
    },
    CardNotInHand {
        card: Card,
    },
    MustFollowSuit {
        suit: Suit,
    },
    /// Jack's Ladder: the card does not fit next to its row.
    CardDoesNotFit {
        card: Card,
    },
    /// Passing is only allowed in Jack's Ladder, with no card that fits
    /// (or only aces, when an ace is not your last card).
    CannotPass,
}

impl fmt::Display for PlayError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            PlayError::DealFinished => write!(f, "the deal is already finished"),
            PlayError::NotYourTurn { expected } => write!(f, "it is seat {expected}'s turn"),
            PlayError::CardNotInHand { card } => write!(f, "{card} is not in your hand"),
            PlayError::MustFollowSuit { suit } => write!(f, "you must follow {suit:?}"),
            PlayError::CardDoesNotFit { card } => write!(f, "{card} cannot be placed yet"),
            PlayError::CannotPass => write!(f, "you cannot pass: you have a card to play"),
        }
    }
}

impl std::error::Error for PlayError {}

/// What happened as a result of one move.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct PlayOutcome {
    pub completed_trick: Option<TrickRecord>,
    /// Jack's Ladder: the mover emptied their hand, finishing in this place (0 = first).
    pub finished_place: Option<usize>,
    /// La Grande: this seat took all 32 cards and scores the sweep instead.
    pub swept_by: Option<Seat>,
    pub deal_finished: bool,
}

impl PlayOutcome {
    fn quiet() -> PlayOutcome {
        PlayOutcome {
            completed_trick: None,
            finished_place: None,
            swept_by: None,
            deal_finished: false,
        }
    }
}

/// Deals an already-ordered deck: packets of 4 starting with the master and going
/// clockwise, twice around the table. `deck[0]` is the first card dealt.
pub fn deal_from_deck(master: Seat, deck: &[Card]) -> [CardSet; NUM_PLAYERS] {
    assert_eq!(
        deck.len(),
        NUM_PLAYERS * CARDS_PER_HAND,
        "a deck has 32 cards"
    );
    let mut hands = [CardSet::EMPTY; NUM_PLAYERS];
    let mut cards = deck.iter().copied();
    for _round in 0..CARDS_PER_HAND / DEAL_PACKET {
        for offset in 0..NUM_PLAYERS {
            let seat = (master + offset) % NUM_PLAYERS;
            for _ in 0..DEAL_PACKET {
                hands[seat].insert(cards.next().expect("deck length checked"));
            }
        }
    }
    hands
}

/// Shuffles a fresh deck and deals it.
pub fn shuffle_and_deal<R: Rng + ?Sized>(master: Seat, rng: &mut R) -> [CardSet; NUM_PLAYERS] {
    let mut deck = full_deck();
    deck.shuffle(rng);
    deal_from_deck(master, &deck)
}

/// Index of the winning card among cards in play order: the highest of the led suit.
pub fn winning_position(cards: &[Card]) -> usize {
    let mut best = 0;
    for (i, &card) in cards.iter().enumerate().skip(1) {
        if card.beats(cards[best]) {
            best = i;
        }
    }
    best
}

/// Jack's Ladder row order: 7 8 9 10 J Q K A.
const LADDER_ORDER: [Rank; 8] = [
    Rank::Seven,
    Rank::Eight,
    Rank::Nine,
    Rank::Ten,
    Rank::Jack,
    Rank::Queen,
    Rank::King,
    Rank::Ace,
];

/// Position of a rank in a Jack's Ladder row (7 = 0, J = 4, A = 7).
pub fn ladder_position(rank: Rank) -> usize {
    LADDER_ORDER
        .iter()
        .position(|&r| r == rank)
        .expect("every rank is in the row")
}

/// The Jack's position: every row starts here.
pub const LADDER_START: usize = 4;

/// Cards that can be placed next on a Jack's Ladder table: every Jack whose row
/// is empty, and the card just beyond each end of every started row.
pub fn ladder_playable(table: CardSet) -> CardSet {
    let mut out = CardSet::EMPTY;
    for suit in Suit::ALL {
        let row = table.of_suit(suit);
        if row.is_empty() {
            out.insert(Card::new(suit, Rank::Jack));
            continue;
        }
        let positions = row.iter().map(|c| ladder_position(c.rank()));
        let (lo, hi) = positions.fold((7, 0), |(lo, hi), p| (lo.min(p), hi.max(p)));
        if lo > 0 {
            out.insert(Card::new(suit, LADDER_ORDER[lo - 1]));
        }
        if hi < 7 {
            out.insert(Card::new(suit, LADDER_ORDER[hi + 1]));
        }
    }
    out
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Deal {
    contract: Contract,
    master: Seat,
    hands: [CardSet; NUM_PLAYERS],
    initial_hands: [CardSet; NUM_PLAYERS],
    /// Every move in order, passes included.
    moves: Vec<Move>,
    turn: Seat,
    /// Every card played so far (trick games: including the trick in progress).
    played: CardSet,
    /// Base points, before the master's doubling.
    base: [i32; NUM_PLAYERS],
    finished: bool,

    // Trick games.
    trick: Vec<Card>,
    leader: Seat,
    tricks: Vec<TrickRecord>,
    taken: [CardSet; NUM_PLAYERS],

    // Jack's Ladder.
    finish_order: Vec<Seat>,
}

impl Deal {
    /// Starts a deal from dealt hands. The master moves first.
    ///
    /// Panics if the hands are not four disjoint sets of 8 cards.
    pub fn new(contract: Contract, master: Seat, hands: [CardSet; NUM_PLAYERS]) -> Deal {
        let mut all = CardSet::EMPTY;
        for hand in hands {
            assert_eq!(
                hand.len() as usize,
                CARDS_PER_HAND,
                "each hand must have 8 cards"
            );
            assert!(all.intersect(hand).is_empty(), "hands must not share cards");
            all = all.union(hand);
        }
        Deal {
            contract,
            master,
            hands,
            initial_hands: hands,
            moves: Vec::with_capacity(48),
            turn: master,
            played: CardSet::EMPTY,
            base: [0; NUM_PLAYERS],
            finished: false,
            trick: Vec::with_capacity(NUM_PLAYERS),
            leader: master,
            tricks: Vec::with_capacity(TRICKS_PER_DEAL),
            taken: [CardSet::EMPTY; NUM_PLAYERS],
            finish_order: Vec::with_capacity(2),
        }
    }

    /// Rebuilds a deal in progress from the cards each seat holds now plus the
    /// public move history. AI uses this to turn a sampled guess of the hidden
    /// hands into a playable state. Fails if the history is illegal for those
    /// hands (for example a guessed hand holds a suit its owner showed void in).
    pub fn resume(
        contract: Contract,
        master: Seat,
        current_hands: [CardSet; NUM_PLAYERS],
        moves: &[Move],
    ) -> Result<Deal, PlayError> {
        let mut initial = current_hands;
        for &(seat, card) in moves {
            if let Some(card) = card {
                initial[seat].insert(card);
            }
        }
        let mut deal = Deal::new(contract, master, initial);
        for &(seat, card) in moves {
            match card {
                Some(card) => deal.play(seat, card)?,
                None => deal.pass(seat)?,
            };
        }
        Ok(deal)
    }

    pub fn contract(&self) -> Contract {
        self.contract
    }

    pub fn master(&self) -> Seat {
        self.master
    }

    pub fn hand(&self, seat: Seat) -> CardSet {
        self.hands[seat]
    }

    pub fn initial_hands(&self) -> [CardSet; NUM_PLAYERS] {
        self.initial_hands
    }

    /// Every move so far, in order.
    pub fn moves(&self) -> &[Move] {
        &self.moves
    }

    /// Cards of the trick in progress, in play order (always empty in Jack's Ladder).
    pub fn current_trick(&self) -> &[Card] {
        &self.trick
    }

    /// `(seat, card)` pairs of the trick in progress.
    pub fn current_trick_plays(&self) -> Vec<(Seat, Card)> {
        self.trick
            .iter()
            .enumerate()
            .map(|(i, &c)| ((self.leader + i) % NUM_PLAYERS, c))
            .collect()
    }

    /// The seat that led (or will lead) the trick in progress.
    pub fn leader(&self) -> Seat {
        self.leader
    }

    pub fn tricks(&self) -> &[TrickRecord] {
        &self.tricks
    }

    pub fn taken(&self) -> [CardSet; NUM_PLAYERS] {
        self.taken
    }

    /// Jack's Ladder: the cards on the table. Empty in trick games.
    pub fn table(&self) -> CardSet {
        if self.contract.is_trick_game() {
            CardSet::EMPTY
        } else {
            self.played
        }
    }

    /// Jack's Ladder: seats that have emptied their hands, first one first.
    pub fn finish_order(&self) -> &[Seat] {
        &self.finish_order
    }

    /// How many times `seat`'s points count: double for the master.
    pub fn multiplier(&self, seat: Seat) -> i32 {
        if seat == self.master {
            MASTER_MULTIPLIER
        } else {
            1
        }
    }

    /// La Grande: the seat that took all 32 cards, if one did.
    pub fn swept_by(&self) -> Option<Seat> {
        if self.contract != Contract::LaGrande || self.tricks.len() < TRICKS_PER_DEAL {
            return None;
        }
        let first = self.tricks[0].winner;
        self.tricks
            .iter()
            .all(|t| t.winner == first)
            .then_some(first)
    }

    /// Base points this deal hands out in total: the contract's points, or the
    /// sweep reward when one player took every card.
    pub fn expected_base_total(&self) -> i32 {
        if self.swept_by().is_some() {
            SWEEP_POINTS
        } else {
            self.contract.base_total()
        }
    }

    /// Points before the master's doubling.
    pub fn base_points(&self) -> [i32; NUM_PLAYERS] {
        self.base
    }

    /// Points each seat scores in this deal, the master's doubling included.
    pub fn points(&self) -> [i32; NUM_PLAYERS] {
        std::array::from_fn(|s| self.base[s] * self.multiplier(s))
    }

    pub fn played(&self) -> CardSet {
        self.played
    }

    pub fn is_finished(&self) -> bool {
        self.finished
    }

    pub fn to_play(&self) -> Option<Seat> {
        if self.finished {
            None
        } else {
            Some(self.turn)
        }
    }

    pub fn led_suit(&self) -> Option<Suit> {
        self.trick.first().map(|c| c.suit())
    }

    /// Cards `seat` may play now. Empty when it is not their turn, or when they
    /// must pass in Jack's Ladder.
    pub fn legal_moves(&self, seat: Seat) -> CardSet {
        if self.to_play() != Some(seat) {
            return CardSet::EMPTY;
        }
        let hand = self.hands[seat];
        if !self.contract.is_trick_game() {
            return hand.intersect(ladder_playable(self.played));
        }
        match self.led_suit() {
            Some(suit) if !hand.of_suit(suit).is_empty() => hand.of_suit(suit),
            _ => hand,
        }
    }

    /// True when it is `seat`'s turn in Jack's Ladder and no card fits.
    pub fn must_pass(&self, seat: Seat) -> bool {
        !self.contract.is_trick_game()
            && self.to_play() == Some(seat)
            && self.legal_moves(seat).is_empty()
    }

    /// True when `seat` may pass in Jack's Ladder: no card fits, or the only
    /// cards that fit are aces and the ace is not their last card. This can
    /// never stall the deal: at least three players are still in, there are
    /// only four aces, and a player down to one card must play it.
    pub fn may_pass(&self, seat: Seat) -> bool {
        if self.contract.is_trick_game() || self.to_play() != Some(seat) {
            return false;
        }
        let legal = self.legal_moves(seat);
        legal.is_empty()
            || (self.hands[seat].len() > 1 && legal.iter().all(|c| c.rank() == Rank::Ace))
    }

    /// The seat and card currently winning the trick in progress.
    pub fn current_winner(&self) -> Option<(Seat, Card)> {
        if self.trick.is_empty() {
            return None;
        }
        let pos = winning_position(&self.trick);
        Some(((self.leader + pos) % NUM_PLAYERS, self.trick[pos]))
    }

    fn check_turn(&self, seat: Seat) -> Result<(), PlayError> {
        let expected = self.to_play().ok_or(PlayError::DealFinished)?;
        if seat == expected {
            Ok(())
        } else {
            Err(PlayError::NotYourTurn { expected })
        }
    }

    /// The next seat clockwise that still holds cards.
    fn next_active(&self, from: Seat) -> Seat {
        let mut seat = left_of(from);
        while self.hands[seat].is_empty() {
            seat = left_of(seat);
        }
        seat
    }

    pub fn play(&mut self, seat: Seat, card: Card) -> Result<PlayOutcome, PlayError> {
        self.check_turn(seat)?;
        let hand = self.hands[seat];
        if !hand.contains(card) {
            return Err(PlayError::CardNotInHand { card });
        }
        if self.contract.is_trick_game() {
            self.play_trick_card(seat, card)
        } else {
            self.play_ladder_card(seat, card)
        }
    }

    /// Jack's Ladder: pass because no card fits (or only an ace does).
    pub fn pass(&mut self, seat: Seat) -> Result<PlayOutcome, PlayError> {
        self.check_turn(seat)?;
        if !self.may_pass(seat) {
            return Err(PlayError::CannotPass);
        }
        self.moves.push((seat, None));
        self.turn = self.next_active(seat);
        Ok(PlayOutcome::quiet())
    }

    fn play_trick_card(&mut self, seat: Seat, card: Card) -> Result<PlayOutcome, PlayError> {
        let hand = self.hands[seat];
        if let Some(suit) = self.led_suit() {
            if card.suit() != suit && !hand.of_suit(suit).is_empty() {
                return Err(PlayError::MustFollowSuit { suit });
            }
        }

        self.hands[seat].remove(card);
        self.played.insert(card);
        self.trick.push(card);
        self.moves.push((seat, Some(card)));

        if self.trick.len() < NUM_PLAYERS {
            self.turn = left_of(seat);
            return Ok(PlayOutcome::quiet());
        }

        let cards = std::mem::replace(&mut self.trick, Vec::with_capacity(NUM_PLAYERS));
        let winner = (self.leader + winning_position(&cards)) % NUM_PLAYERS;
        let set: CardSet = cards.iter().copied().collect();
        let base = self.contract.trick_points(set, self.tricks.len());
        let record = TrickRecord {
            leader: self.leader,
            cards,
            winner,
            points: base * self.multiplier(winner),
        };

        self.taken[winner] = self.taken[winner].union(set);
        self.base[winner] += base;
        self.leader = winner;
        self.turn = winner;
        self.tricks.push(record.clone());
        self.finished = self.contract.is_finished(self.played, self.tricks.len());

        // La Grande: taking every card turns 320 points into a reward.
        let mut swept_by = None;
        if self.finished && self.contract == Contract::LaGrande && self.taken[winner].len() == 32 {
            self.base[winner] = SWEEP_POINTS;
            swept_by = Some(winner);
        }

        Ok(PlayOutcome {
            completed_trick: Some(record),
            finished_place: None,
            swept_by,
            deal_finished: self.finished,
        })
    }

    fn play_ladder_card(&mut self, seat: Seat, card: Card) -> Result<PlayOutcome, PlayError> {
        if !ladder_playable(self.played).contains(card) {
            return Err(PlayError::CardDoesNotFit { card });
        }
        self.hands[seat].remove(card);
        self.played.insert(card);
        self.moves.push((seat, Some(card)));

        let mut outcome = PlayOutcome::quiet();
        if self.hands[seat].is_empty() {
            let place = self.finish_order.len();
            self.finish_order.push(seat);
            self.base[seat] += LADDER_POINTS[place];
            outcome.finished_place = Some(place);
            if self.finish_order.len() == LADDER_POINTS.len() {
                self.finished = true;
                outcome.deal_finished = true;
                return Ok(outcome);
            }
        }
        // An ace earns another turn straight away (if any cards are left).
        self.turn = if card.rank() == Rank::Ace && !self.hands[seat].is_empty() {
            seat
        } else {
            self.next_active(seat)
        };
        Ok(outcome)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn set(cards: &str) -> CardSet {
        cards
            .split_whitespace()
            .map(|c| c.parse::<Card>().unwrap())
            .collect()
    }

    #[test]
    fn an_ace_that_is_the_last_card_must_be_played_and_ends_the_turn() {
        let mut deal = Deal::new(
            Contract::JacksLadder,
            0,
            [
                set("AH 7S 8S 9S 10S 7D 8D 9D"),
                set("JH JS JD JC QS QD QC KS"),
                set("QH KD KC AS AD AC 10D 7C"),
                set("KH 7H 8H 9H 10H 8C 9C 10C"),
            ],
        );
        // Jump to a position where seat 0 holds only the A♥ and the K♥ is laid.
        deal.hands[0] = set("AH");
        deal.played = set("JH QH KH");
        assert_eq!(deal.legal_moves(0), set("AH"));
        assert!(!deal.may_pass(0), "the last card cannot be held back");
        let out = deal.play(0, "AH".parse().unwrap()).unwrap();
        assert_eq!(out.finished_place, Some(0));
        assert_eq!(deal.to_play(), Some(1), "out of cards: no extra turn");
    }
}
