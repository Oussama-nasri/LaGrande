//! What one player is allowed to know.

use serde::{Deserialize, Serialize};

use crate::card::{Card, CardSet, Rank, Suit};
use crate::contract::{Contract, ContractSet};
use crate::deal::{ladder_playable, Move, TrickRecord, CARDS_PER_HAND};
use crate::game::{Action, Phase, RuleConfig};
use crate::seat::{Seat, NUM_PLAYERS};

/// A player's view of the match: their own hand plus public information.
/// Servers send only this to clients, and bots decide only from this.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct PlayerView {
    pub seat: Seat,
    pub phase: Phase,
    pub master: Seat,
    pub dealer: Seat,
    pub masters_completed: usize,
    pub deals_played: usize,
    /// How many deals the match has: 32, or 4 in a short match.
    #[serde(default = "full_match")]
    pub total_deals: usize,
    /// Games the master still has to play.
    pub remaining: ContractSet,
    /// The game being played, once chosen.
    pub contract: Option<Contract>,
    pub hand: CardSet,
    pub hand_sizes: [u32; NUM_PLAYERS],
    pub to_play: Option<Seat>,
    /// Trick games: the seat leading the trick in progress.
    pub leader: Option<Seat>,
    /// Trick games: the trick in progress.
    pub current_trick: Vec<(Seat, Card)>,
    /// Trick games: completed tricks of the current deal.
    pub tricks: Vec<TrickRecord>,
    /// Trick games: cards each seat has collected in the current deal.
    pub taken: [CardSet; NUM_PLAYERS],
    /// Trick games: how many tricks each seat has won in the current deal.
    #[serde(default)]
    pub tricks_won: [u32; NUM_PLAYERS],
    /// Jack's Ladder: the cards on the table.
    pub table: CardSet,
    /// Jack's Ladder: seats that have emptied their hands, first one first.
    pub finished: Vec<Seat>,
    /// Every move of the current deal, in order (`None` is a pass).
    pub moves: Vec<Move>,
    /// Points scored in the current deal, the master's doubling included.
    pub deal_points: [i32; NUM_PLAYERS],
    pub totals: [i32; NUM_PLAYERS],
    /// Points scored over the last [`RECENT_DEALS`](crate::game::RECENT_DEALS)
    /// finished deals: who is on form right now.
    #[serde(default)]
    pub recent_points: [i32; NUM_PLAYERS],
    /// Legal actions, filled only when it is this seat's turn.
    pub legal: Vec<Action>,
}

fn full_match() -> usize {
    RuleConfig::default().total_deals()
}

impl PlayerView {
    /// What a person sitting at the table can look at right now. Collected
    /// cards are face down: only the last trick may be looked at, whoever
    /// took it, and the points of a trick game are counted when it ends.
    ///
    /// Everything removed here was seen by everyone when it was played, so
    /// bots, which remember like a sharp player, keep the full view. Send this
    /// one to human clients.
    pub fn at_the_table(&self) -> PlayerView {
        let mut v = self.clone();
        if v.contract.is_some_and(|c| c.is_trick_game()) {
            let last = v.tricks.pop();
            v.tricks = last.into_iter().collect();
            v.taken = [CardSet::EMPTY; NUM_PLAYERS];
            let in_trick = v.current_trick.len();
            v.moves = v.moves.split_off(v.moves.len() - in_trick);
            v.deal_points = [0; NUM_PLAYERS];
        }
        v
    }

    pub fn is_my_turn(&self) -> bool {
        self.to_play == Some(self.seat)
    }

    /// Every card played in the current deal.
    pub fn played_cards(&self) -> CardSet {
        self.moves.iter().filter_map(|&(_, c)| c).collect()
    }

    /// Cards whose location this seat does not know: not in its hand, not yet played.
    pub fn unseen_cards(&self) -> CardSet {
        CardSet::FULL.minus(self.hand).minus(self.played_cards())
    }

    /// Trick games: `voids[seat][suit]` is true when `seat` has shown it holds
    /// no card of `suit` (it failed to follow that suit earlier in this deal).
    pub fn known_voids(&self) -> [[bool; 4]; NUM_PLAYERS] {
        let mut voids = [[false; 4]; NUM_PLAYERS];
        let mut mark = |plays: &mut dyn Iterator<Item = (Seat, Card)>| {
            let mut led: Option<Suit> = None;
            for (seat, card) in plays {
                match led {
                    None => led = Some(card.suit()),
                    Some(suit) if card.suit() != suit => voids[seat][suit.index()] = true,
                    Some(_) => {}
                }
            }
        };
        for trick in &self.tricks {
            mark(&mut trick.plays());
        }
        mark(&mut self.current_trick.iter().copied());
        voids
    }

    /// Cards each seat certainly does not hold, as revealed by play:
    /// - trick games: every card of a suit the seat failed to follow;
    /// - Jack's Ladder: every card that fitted on the table when the seat passed.
    ///
    /// AI uses this to guess the hidden hands realistically.
    pub fn known_absent(&self) -> [CardSet; NUM_PLAYERS] {
        let mut absent = [CardSet::EMPTY; NUM_PLAYERS];
        match self.contract {
            Some(c) if c.is_trick_game() => {
                for (seat, voids) in self.known_voids().iter().enumerate() {
                    for suit in Suit::ALL {
                        if voids[suit.index()] {
                            absent[seat] = absent[seat].union(CardSet::suit(suit));
                        }
                    }
                }
            }
            Some(_) => {
                let mut table = CardSet::EMPTY;
                let mut held = [CARDS_PER_HAND; NUM_PLAYERS];
                for &(seat, card) in &self.moves {
                    match card {
                        Some(card) => {
                            table.insert(card);
                            held[seat] -= 1;
                        }
                        // A pass shows that nothing fitted, except perhaps an
                        // ace held back while other cards remained in hand.
                        None => {
                            let aces_too = held[seat] == 1;
                            let fits = ladder_playable(table)
                                .iter()
                                .filter(|c| c.rank() != Rank::Ace || aces_too)
                                .collect::<CardSet>();
                            absent[seat] = absent[seat].union(fits)
                        }
                    }
                }
            }
            None => {}
        }
        absent
    }
}
