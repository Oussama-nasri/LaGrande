//! The eight small games ("contracts") and their scoring.

use std::fmt;

use serde::{Deserialize, Serialize};

use crate::card::{Card, CardSet, Suit};
use crate::deal::TRICKS_PER_DEAL;

/// One of the eight small games a master can choose. Points are penalties.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Contract {
    /// 5 points per diamond collected.
    DiamondRush = 0,
    /// 60 points for collecting the King of Hearts; the deal stops then.
    KillTheKing = 1,
    /// 60 points for collecting the 8 of Clubs; the deal stops then.
    CursedEight = 2,
    /// 40 points for winning the final (8th) trick.
    LastCall = 3,
    /// 20 points per Queen collected.
    LadiesNight = 4,
    /// 5 points per trick won.
    GreedyHands = 5,
    /// All six trick rules at once; all 8 tricks are always played.
    LaGrande = 6,
    /// Not a trick game: build the suit rows from the Jacks outwards. The first
    /// player out scores -100, the second -50.
    JacksLadder = 7,
}

const DIAMOND_POINTS: i32 = 5;
const KING_OF_HEARTS_POINTS: i32 = 60;
const EIGHT_OF_CLUBS_POINTS: i32 = 60;
const LAST_TRICK_POINTS: i32 = 40;
const QUEEN_POINTS: i32 = 20;
const TRICK_POINTS: i32 = 5;

/// Jack's Ladder: points for the first and second player to empty their hand.
pub const LADDER_POINTS: [i32; 2] = [-100, -50];

/// La Grande: a player who takes all 32 cards (every trick) scores the 320
/// points those cards carry as a reward instead: -320.
pub const SWEEP_POINTS: i32 = -320;

/// The master's points count this many times, in every game.
pub const MASTER_MULTIPLIER: i32 = 2;

impl Contract {
    pub const ALL: [Contract; 8] = [
        Contract::DiamondRush,
        Contract::KillTheKing,
        Contract::CursedEight,
        Contract::LastCall,
        Contract::LadiesNight,
        Contract::GreedyHands,
        Contract::LaGrande,
        Contract::JacksLadder,
    ];

    pub const COUNT: usize = 8;

    pub const fn index(self) -> usize {
        self as usize
    }

    pub fn from_index(index: usize) -> Contract {
        Contract::ALL[index]
    }

    /// Games 1–7 are played in tricks; Jack's Ladder is not.
    pub const fn is_trick_game(self) -> bool {
        !matches!(self, Contract::JacksLadder)
    }

    pub const fn name(self) -> &'static str {
        match self {
            Contract::DiamondRush => "Diamond Rush",
            Contract::KillTheKing => "Kill the King",
            Contract::CursedEight => "The Cursed Eight",
            Contract::LastCall => "Last Call",
            Contract::LadiesNight => "Ladies' Night",
            Contract::GreedyHands => "Greedy Hands",
            Contract::LaGrande => "La Grande",
            Contract::JacksLadder => "Jack's Ladder",
        }
    }

    pub const fn description(self) -> &'static str {
        match self {
            Contract::DiamondRush => "5 points for each diamond you collect.",
            Contract::KillTheKing => "60 points for collecting the King of Hearts. The game stops then.",
            Contract::CursedEight => "60 points for collecting the 8 of Clubs. The game stops then.",
            Contract::LastCall => "40 points for winning the last trick.",
            Contract::LadiesNight => "20 points for each Queen you collect.",
            Contract::GreedyHands => "5 points for each trick you win.",
            Contract::LaGrande => {
                "Every trick rule at once. All 8 tricks are played. Take all 32 cards and score -320 instead."
            }
            Contract::JacksLadder => {
                "Build the four suit rows outwards from the Jacks. An ace earns another turn. First out scores -100, second -50."
            }
        }
    }

    /// Total base points (before the master's doubling) one deal hands out.
    pub const fn base_total(self) -> i32 {
        match self {
            Contract::DiamondRush => 8 * DIAMOND_POINTS,
            Contract::KillTheKing => KING_OF_HEARTS_POINTS,
            Contract::CursedEight => EIGHT_OF_CLUBS_POINTS,
            Contract::LastCall => LAST_TRICK_POINTS,
            Contract::LadiesNight => 4 * QUEEN_POINTS,
            Contract::GreedyHands => TRICKS_PER_DEAL as i32 * TRICK_POINTS,
            Contract::LaGrande => 320,
            Contract::JacksLadder => LADDER_POINTS[0] + LADDER_POINTS[1],
        }
    }

    /// The largest number of points (in absolute value) one player can score
    /// in a deal, as master. AI uses it to bring scores into a common range.
    pub const fn score_scale(self) -> i32 {
        match self {
            Contract::JacksLadder => -LADDER_POINTS[0] * MASTER_MULTIPLIER,
            _ => self.base_total() * MASTER_MULTIPLIER,
        }
    }

    fn rules(self) -> &'static [Contract] {
        const ALL_RULES: [Contract; 6] = [
            Contract::DiamondRush,
            Contract::KillTheKing,
            Contract::CursedEight,
            Contract::LastCall,
            Contract::LadiesNight,
            Contract::GreedyHands,
        ];
        match self {
            Contract::LaGrande => &ALL_RULES,
            Contract::DiamondRush => &ALL_RULES[0..1],
            Contract::KillTheKing => &ALL_RULES[1..2],
            Contract::CursedEight => &ALL_RULES[2..3],
            Contract::LastCall => &ALL_RULES[3..4],
            Contract::LadiesNight => &ALL_RULES[4..5],
            Contract::GreedyHands => &ALL_RULES[5..6],
            Contract::JacksLadder => &[],
        }
    }

    /// Base points the winner of a trick receives. `trick_index` counts from 0.
    /// Always 0 for Jack's Ladder, which has no tricks.
    pub fn trick_points(self, cards: CardSet, trick_index: usize) -> i32 {
        self.rules()
            .iter()
            .map(|rule| match rule {
                Contract::DiamondRush => {
                    DIAMOND_POINTS * cards.of_suit(Suit::Diamonds).len() as i32
                }
                Contract::KillTheKing => {
                    if cards.contains(Card::KING_OF_HEARTS) {
                        KING_OF_HEARTS_POINTS
                    } else {
                        0
                    }
                }
                Contract::CursedEight => {
                    if cards.contains(Card::EIGHT_OF_CLUBS) {
                        EIGHT_OF_CLUBS_POINTS
                    } else {
                        0
                    }
                }
                Contract::LastCall => {
                    if trick_index == TRICKS_PER_DEAL - 1 {
                        LAST_TRICK_POINTS
                    } else {
                        0
                    }
                }
                Contract::LadiesNight => {
                    QUEEN_POINTS * cards.intersect(CardSet::QUEENS).len() as i32
                }
                Contract::GreedyHands => TRICK_POINTS,
                Contract::LaGrande | Contract::JacksLadder => {
                    unreachable!("not a single trick rule")
                }
            })
            .sum()
    }

    /// Base points a single card carries under this contract (used by heuristics).
    pub fn card_penalty(self, card: Card) -> i32 {
        self.trick_points(CardSet::single(card), 0)
            - if self.rules().contains(&Contract::GreedyHands) {
                TRICK_POINTS
            } else {
                0
            }
    }

    /// Whether a trick game is over, given every card collected so far and the
    /// number of completed tricks. Jack's Ladder ends differently (see `Deal`).
    pub fn is_finished(self, collected: CardSet, tricks_played: usize) -> bool {
        if tricks_played >= TRICKS_PER_DEAL {
            return true;
        }
        match self {
            Contract::DiamondRush => collected.of_suit(Suit::Diamonds).len() == 8,
            Contract::KillTheKing => collected.contains(Card::KING_OF_HEARTS),
            Contract::CursedEight => collected.contains(Card::EIGHT_OF_CLUBS),
            Contract::LadiesNight => collected.intersect(CardSet::QUEENS).len() == 4,
            Contract::LastCall
            | Contract::GreedyHands
            | Contract::LaGrande
            | Contract::JacksLadder => false,
        }
    }
}

impl fmt::Display for Contract {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(self.name())
    }
}

/// A set of contracts, e.g. the games a master still has to play.
#[derive(Clone, Copy, Default, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(from = "Vec<Contract>", into = "Vec<Contract>")]
pub struct ContractSet(u8);

impl ContractSet {
    pub const EMPTY: ContractSet = ContractSet(0);
    pub const ALL: ContractSet = ContractSet(0xFF);

    pub const fn contains(self, contract: Contract) -> bool {
        self.0 & (1 << contract as u8) != 0
    }

    pub fn insert(&mut self, contract: Contract) {
        self.0 |= 1 << contract as u8;
    }

    pub fn remove(&mut self, contract: Contract) {
        self.0 &= !(1 << contract as u8);
    }

    pub const fn len(self) -> u32 {
        self.0.count_ones()
    }

    pub const fn is_empty(self) -> bool {
        self.0 == 0
    }

    pub fn iter(self) -> impl Iterator<Item = Contract> {
        Contract::ALL.into_iter().filter(move |c| self.contains(*c))
    }
}

impl FromIterator<Contract> for ContractSet {
    fn from_iter<I: IntoIterator<Item = Contract>>(iter: I) -> ContractSet {
        let mut set = ContractSet::EMPTY;
        for c in iter {
            set.insert(c);
        }
        set
    }
}

impl From<Vec<Contract>> for ContractSet {
    fn from(v: Vec<Contract>) -> ContractSet {
        v.into_iter().collect()
    }
}

impl From<ContractSet> for Vec<Contract> {
    fn from(set: ContractSet) -> Vec<Contract> {
        set.iter().collect()
    }
}

impl fmt::Debug for ContractSet {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.debug_set().entries(self.iter()).finish()
    }
}
