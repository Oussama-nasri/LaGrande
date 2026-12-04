//! Cards, suits, ranks and compact card sets.
//!
//! A card is a number `0..32` laid out as `suit * 8 + strength`, where strength
//! runs 7 (weakest) .. Ace (strongest). A [`CardSet`] is a `u32` bitmask over
//! those numbers, so every set operation is a single machine instruction.

use std::fmt;
use std::str::FromStr;

use serde::{Deserialize, Serialize};

#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Suit {
    Spades = 0,
    Hearts = 1,
    Diamonds = 2,
    Clubs = 3,
}

impl Suit {
    pub const ALL: [Suit; 4] = [Suit::Spades, Suit::Hearts, Suit::Diamonds, Suit::Clubs];

    pub const fn index(self) -> usize {
        self as usize
    }

    pub fn from_index(index: usize) -> Suit {
        Suit::ALL[index]
    }

    /// ASCII letter used in card notation: S, H, D, C.
    pub const fn letter(self) -> char {
        match self {
            Suit::Spades => 'S',
            Suit::Hearts => 'H',
            Suit::Diamonds => 'D',
            Suit::Clubs => 'C',
        }
    }

    pub const fn symbol(self) -> char {
        match self {
            Suit::Spades => '♠',
            Suit::Hearts => '♥',
            Suit::Diamonds => '♦',
            Suit::Clubs => '♣',
        }
    }
}

/// Card rank, declared from weakest to strongest so the discriminant is the strength.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Rank {
    Seven = 0,
    Eight = 1,
    Nine = 2,
    Jack = 3,
    Queen = 4,
    King = 5,
    Ten = 6,
    Ace = 7,
}

impl Rank {
    /// All ranks, weakest first.
    pub const ALL: [Rank; 8] = [
        Rank::Seven,
        Rank::Eight,
        Rank::Nine,
        Rank::Jack,
        Rank::Queen,
        Rank::King,
        Rank::Ten,
        Rank::Ace,
    ];

    /// 0 for a Seven up to 7 for an Ace.
    pub const fn strength(self) -> u8 {
        self as u8
    }

    pub fn from_strength(strength: usize) -> Rank {
        Rank::ALL[strength]
    }

    pub const fn label(self) -> &'static str {
        match self {
            Rank::Seven => "7",
            Rank::Eight => "8",
            Rank::Nine => "9",
            Rank::Jack => "J",
            Rank::Queen => "Q",
            Rank::King => "K",
            Rank::Ten => "10",
            Rank::Ace => "A",
        }
    }
}

/// One of the 32 cards. Serialized as a short string such as `"KH"` or `"10S"`.
#[derive(Clone, Copy, PartialEq, Eq, Hash, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(try_from = "String", into = "String")]
pub struct Card(u8);

impl Card {
    pub const KING_OF_HEARTS: Card = Card::new(Suit::Hearts, Rank::King);
    pub const EIGHT_OF_CLUBS: Card = Card::new(Suit::Clubs, Rank::Eight);

    pub const fn new(suit: Suit, rank: Rank) -> Card {
        Card(suit as u8 * 8 + rank as u8)
    }

    /// Builds a card from its index `0..32`. Panics on an out-of-range index.
    pub fn from_index(index: usize) -> Card {
        assert!(index < 32, "card index {index} out of range");
        Card(index as u8)
    }

    pub const fn index(self) -> usize {
        self.0 as usize
    }

    pub fn suit(self) -> Suit {
        Suit::from_index(self.0 as usize / 8)
    }

    pub fn rank(self) -> Rank {
        Rank::from_strength(self.0 as usize % 8)
    }

    /// True if `self` wins against `other` when both are of the same suit.
    /// Cards of different suits never beat each other: only the led suit can win.
    pub fn beats(self, other: Card) -> bool {
        self.0 / 8 == other.0 / 8 && self.0 > other.0
    }
}

impl fmt::Display for Card {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "{}{}", self.rank().label(), self.suit().letter())
    }
}

impl fmt::Debug for Card {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        fmt::Display::fmt(self, f)
    }
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct ParseCardError(pub String);

impl fmt::Display for ParseCardError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "invalid card: {:?}", self.0)
    }
}

impl std::error::Error for ParseCardError {}

impl FromStr for Card {
    type Err = ParseCardError;

    /// Parses `"AS"`, `"10h"`, `"TD"`, `"Q♣"` and similar.
    fn from_str(s: &str) -> Result<Card, ParseCardError> {
        let err = || ParseCardError(s.to_string());
        let trimmed = s.trim();
        let mut chars = trimmed.chars();
        let suit_char = chars.next_back().ok_or_else(err)?;
        let suit = match suit_char.to_ascii_uppercase() {
            'S' | '♠' => Suit::Spades,
            'H' | '♥' => Suit::Hearts,
            'D' | '♦' => Suit::Diamonds,
            'C' | '♣' => Suit::Clubs,
            _ => return Err(err()),
        };
        let rank = match chars.as_str().to_ascii_uppercase().as_str() {
            "7" => Rank::Seven,
            "8" => Rank::Eight,
            "9" => Rank::Nine,
            "J" => Rank::Jack,
            "Q" => Rank::Queen,
            "K" => Rank::King,
            "10" | "T" => Rank::Ten,
            "A" => Rank::Ace,
            _ => return Err(err()),
        };
        Ok(Card::new(suit, rank))
    }
}

impl TryFrom<String> for Card {
    type Error = ParseCardError;
    fn try_from(s: String) -> Result<Card, ParseCardError> {
        s.parse()
    }
}

impl From<Card> for String {
    fn from(card: Card) -> String {
        card.to_string()
    }
}

/// The 32-card deck in index order (unshuffled).
pub fn full_deck() -> Vec<Card> {
    (0..32).map(Card::from_index).collect()
}

/// A set of cards as a 32-bit mask. Serialized as a list of cards.
#[derive(Clone, Copy, Default, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(from = "Vec<Card>", into = "Vec<Card>")]
pub struct CardSet(u32);

impl CardSet {
    pub const EMPTY: CardSet = CardSet(0);
    pub const FULL: CardSet = CardSet(u32::MAX);
    /// The four Queens.
    pub const QUEENS: CardSet = CardSet(0x1010_1010);

    pub const fn from_bits(bits: u32) -> CardSet {
        CardSet(bits)
    }

    pub const fn bits(self) -> u32 {
        self.0
    }

    /// Every card of `suit`.
    pub const fn suit(suit: Suit) -> CardSet {
        CardSet(0xFF << (suit as u32 * 8))
    }

    pub const fn single(card: Card) -> CardSet {
        CardSet(1 << card.0)
    }

    pub const fn contains(self, card: Card) -> bool {
        self.0 & (1 << card.0) != 0
    }

    pub fn insert(&mut self, card: Card) {
        self.0 |= 1 << card.0;
    }

    pub fn remove(&mut self, card: Card) {
        self.0 &= !(1 << card.0);
    }

    pub const fn len(self) -> u32 {
        self.0.count_ones()
    }

    pub const fn is_empty(self) -> bool {
        self.0 == 0
    }

    /// The cards of this set that belong to `suit`.
    pub const fn of_suit(self, suit: Suit) -> CardSet {
        CardSet(self.0 & CardSet::suit(suit).0)
    }

    pub const fn union(self, other: CardSet) -> CardSet {
        CardSet(self.0 | other.0)
    }

    pub const fn intersect(self, other: CardSet) -> CardSet {
        CardSet(self.0 & other.0)
    }

    pub const fn minus(self, other: CardSet) -> CardSet {
        CardSet(self.0 & !other.0)
    }

    /// Cards in index order: by suit, then weakest to strongest.
    pub fn iter(self) -> CardSetIter {
        CardSetIter(self.0)
    }

    /// The card with the highest index. Within a single suit this is the strongest card.
    pub fn highest(self) -> Option<Card> {
        if self.0 == 0 {
            None
        } else {
            Some(Card(31 - self.0.leading_zeros() as u8))
        }
    }

    /// The card with the lowest index. Within a single suit this is the weakest card.
    pub fn lowest(self) -> Option<Card> {
        if self.0 == 0 {
            None
        } else {
            Some(Card(self.0.trailing_zeros() as u8))
        }
    }
}

pub struct CardSetIter(u32);

impl Iterator for CardSetIter {
    type Item = Card;

    fn next(&mut self) -> Option<Card> {
        if self.0 == 0 {
            return None;
        }
        let index = self.0.trailing_zeros() as u8;
        self.0 &= self.0 - 1;
        Some(Card(index))
    }

    fn size_hint(&self) -> (usize, Option<usize>) {
        let n = self.0.count_ones() as usize;
        (n, Some(n))
    }
}

impl ExactSizeIterator for CardSetIter {}

impl IntoIterator for CardSet {
    type Item = Card;
    type IntoIter = CardSetIter;
    fn into_iter(self) -> CardSetIter {
        self.iter()
    }
}

impl FromIterator<Card> for CardSet {
    fn from_iter<I: IntoIterator<Item = Card>>(iter: I) -> CardSet {
        let mut set = CardSet::EMPTY;
        for card in iter {
            set.insert(card);
        }
        set
    }
}

impl From<Vec<Card>> for CardSet {
    fn from(cards: Vec<Card>) -> CardSet {
        cards.into_iter().collect()
    }
}

impl From<CardSet> for Vec<Card> {
    fn from(set: CardSet) -> Vec<Card> {
        set.iter().collect()
    }
}

impl fmt::Debug for CardSet {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.debug_list().entries(self.iter()).finish()
    }
}

impl fmt::Display for CardSet {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        let mut first = true;
        for card in self.iter() {
            if !first {
                f.write_str(" ")?;
            }
            first = false;
            write!(f, "{card}")?;
        }
        Ok(())
    }
}
