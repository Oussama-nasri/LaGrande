//! Rule tests. Each one maps to a line of docs/RULES.md.

use rand::seq::SliceRandom;
use rand::SeedableRng;
use rand_chacha::ChaCha8Rng;

use lagrande_core::bot::{Bot, HeuristicBot, RandomBot};
use lagrande_core::deal::{deal_from_deck, shuffle_and_deal};
use lagrande_core::encode::{
    action_from_index, action_index, encode, legal_mask, ACTION_SIZE, OBS_SIZE,
};
use lagrande_core::*;

fn card(s: &str) -> Card {
    s.parse().unwrap()
}

fn set(cards: &str) -> CardSet {
    cards.split_whitespace().map(card).collect()
}

/// Plays a deal to the end with random legal moves (passing when forced).
fn random_playout(deal: &mut Deal, rng: &mut ChaCha8Rng) {
    while let Some(seat) = deal.to_play() {
        let legal: Vec<Card> = deal.legal_moves(seat).iter().collect();
        match legal.choose(rng) {
            Some(&c) => deal.play(seat, c).unwrap(),
            None => deal.pass(seat).unwrap(),
        };
    }
}

#[test]
fn deck_has_32_unique_cards_that_round_trip_as_text() {
    let deck = full_deck();
    assert_eq!(deck.len(), 32);
    assert_eq!(deck.iter().copied().collect::<CardSet>(), CardSet::FULL);
    for c in deck {
        assert_eq!(c.to_string().parse::<Card>().unwrap(), c);
    }
    assert_eq!(card("10h"), Card::new(Suit::Hearts, Rank::Ten));
    assert_eq!(card("K♥"), Card::KING_OF_HEARTS);
    assert!("1H".parse::<Card>().is_err());
}

#[test]
fn rank_order_is_ace_ten_king_queen_jack_nine_eight_seven() {
    let order = ["AS", "10S", "KS", "QS", "JS", "9S", "8S", "7S"];
    for pair in order.windows(2) {
        assert!(
            card(pair[0]).beats(card(pair[1])),
            "{} should beat {}",
            pair[0],
            pair[1]
        );
        assert!(!card(pair[1]).beats(card(pair[0])));
    }
    assert!(!card("AH").beats(card("7S")), "a different suit never wins");
    assert_eq!(CardSet::QUEENS, set("QS QH QD QC"));
}

#[test]
fn dealer_is_right_of_master_and_deals_packets_of_four_starting_with_master() {
    assert_eq!(dealer_for(0), 3);
    assert_eq!(dealer_for(2), 1);
    assert_eq!(left_of(3), 0);

    let deck = full_deck();
    let master = 2;
    let hands = deal_from_deck(master, &deck);
    let packet = |from: usize| deck[from..from + 4].iter().copied().collect::<CardSet>();
    assert_eq!(
        hands[2],
        packet(0).union(packet(16)),
        "master gets the first packet"
    );
    assert_eq!(hands[3], packet(4).union(packet(20)));
    assert_eq!(hands[0], packet(8).union(packet(24)));
    assert_eq!(
        hands[1],
        packet(12).union(packet(28)),
        "dealer (seat 1) gets the last packet"
    );
}

#[test]
fn shuffled_deals_partition_the_deck() {
    let mut rng = ChaCha8Rng::seed_from_u64(7);
    for _ in 0..100 {
        let hands = shuffle_and_deal(1, &mut rng);
        let mut all = CardSet::EMPTY;
        for h in hands {
            assert_eq!(h.len(), 8);
            assert!(all.intersect(h).is_empty());
            all = all.union(h);
        }
        assert_eq!(all, CardSet::FULL);
    }
}

/// A fixed deal used by the play tests. Seat 0 is master and leads.
fn fixed_hands() -> [CardSet; 4] {
    [
        set("AS 7S KH 8C 7D 8D 9D JD"),
        set("10S 9S AH 7H AC 10C QD KD"),
        set("KS QS 10H QH KC 9C AD 10D"),
        set("JS 8S JH 9H 8H QC JC 7C"),
    ]
}

#[test]
fn players_must_follow_suit_and_highest_of_led_suit_wins() {
    let mut deal = Deal::new(Contract::GreedyHands, 0, fixed_hands());
    assert_eq!(deal.to_play(), Some(0), "the master leads");
    deal.play(0, card("7S")).unwrap();

    assert_eq!(deal.legal_moves(1), set("10S 9S"));
    assert_eq!(
        deal.play(1, card("AH")),
        Err(PlayError::MustFollowSuit { suit: Suit::Spades })
    );
    assert_eq!(
        deal.play(2, card("KS")),
        Err(PlayError::NotYourTurn { expected: 1 })
    );
    assert_eq!(
        deal.play(1, card("AS")),
        Err(PlayError::CardNotInHand { card: card("AS") })
    );

    deal.play(1, card("9S")).unwrap();
    deal.play(2, card("KS")).unwrap();
    let out = deal.play(3, card("JS")).unwrap();
    let trick = out.completed_trick.unwrap();
    assert_eq!(trick.winner, 2, "KS is the highest spade");
    assert_eq!(trick.points, 5);
    assert_eq!(deal.to_play(), Some(2), "the winner leads next");
}

#[test]
fn a_void_player_may_play_anything_and_off_suit_cards_never_win() {
    let mut deal = Deal::new(Contract::KillTheKing, 0, fixed_hands());
    // Diamonds: seat 3 has none.
    deal.play(0, card("7D")).unwrap();
    deal.play(1, card("QD")).unwrap();
    deal.play(2, card("10D")).unwrap();
    assert_eq!(
        deal.legal_moves(3),
        deal.hand(3),
        "void in diamonds: any card is legal"
    );
    let trick = deal.play(3, card("JH")).unwrap().completed_trick.unwrap();
    assert_eq!(trick.winner, 2, "10D wins; the off-suit heart cannot");
}

#[test]
fn the_king_of_hearts_can_be_kept_until_it_is_the_only_heart_left() {
    // Seat 3 holds KH with no diamonds, so it may keep the King on a diamond lead.
    let mut hands = fixed_hands();
    hands[0] = set("AS 7S JH 8C 7D 8D 9D JD");
    hands[3] = set("JS 8S KH 9H 8H QC JC 7C");
    let mut deal = Deal::new(Contract::KillTheKing, 0, hands);
    deal.play(0, card("7D")).unwrap();
    deal.play(1, card("QD")).unwrap();
    deal.play(2, card("AD")).unwrap();
    assert!(
        deal.legal_moves(3).contains(card("7C")),
        "void: KH may be kept"
    );
    deal.play(3, card("7C")).unwrap(); // seat 2 wins with AD

    // Hearts led: seat 3 still has other hearts, so it need not play the King.
    deal.play(2, card("10H")).unwrap();
    assert_eq!(deal.legal_moves(3), set("KH 9H 8H"));
    deal.play(3, card("8H")).unwrap();
    deal.play(0, card("JH")).unwrap();
    deal.play(1, card("7H")).unwrap(); // seat 2 wins with 10H
    deal.play(2, card("QH")).unwrap();
    deal.play(3, card("9H")).unwrap();
    deal.play(0, card("7S")).unwrap(); // seat 0 is now void in hearts
    deal.play(1, card("AH")).unwrap(); // seat 1 wins with AH, seat 3 still has KH

    // Seat 1 has no hearts left, so it leads clubs and seat 3 keeps the King.
    assert_eq!(deal.to_play(), Some(1));
    assert!(deal.hand(1).of_suit(Suit::Hearts).is_empty());
    deal.play(1, card("10C")).unwrap();
    deal.play(2, card("KC")).unwrap();
    deal.play(3, card("QC")).unwrap();
    deal.play(0, card("8C")).unwrap(); // seat 1 wins with 10C
    deal.play(1, card("AC")).unwrap();
    deal.play(2, card("9C")).unwrap();
    deal.play(3, card("JC")).unwrap();
    deal.play(0, card("JD")).unwrap(); // seat 1 wins with AC
    assert!(!deal.is_finished());
    assert_eq!(
        deal.points(),
        [0, 0, 0, 0],
        "nobody has collected the King yet"
    );

    // Seat 1 leads spades and seat 0 wins; on the next diamond lead seat 3 dumps the King.
    deal.play(1, card("9S")).unwrap();
    deal.play(2, card("KS")).unwrap();
    deal.play(3, card("8S")).unwrap();
    deal.play(0, card("AS")).unwrap(); // seat 0 wins with AS
    deal.play(0, card("8D")).unwrap();
    deal.play(1, card("KD")).unwrap();
    deal.play(2, card("10D")).unwrap();
    assert_eq!(
        deal.legal_moves(3),
        set("KH JS"),
        "void in diamonds: free choice"
    );
    let out = deal.play(3, card("KH")).unwrap(); // seat 3 throws the King on seat 2's trick
    let trick = out.completed_trick.unwrap();
    assert_eq!(trick.winner, 2, "10D wins the diamond trick");
    assert_eq!(trick.points, 60);
    assert!(
        out.deal_finished,
        "Kill the King stops when the King is collected"
    );
    assert_eq!(deal.points(), [0, 0, 60, 0]);
}

#[test]
fn the_only_card_of_the_led_suit_must_be_played() {
    // Seat 0's only heart is KH: when hearts are led it is forced.
    let mut deal = Deal::new(Contract::KillTheKing, 0, fixed_hands());
    deal.play(0, card("7S")).unwrap();
    deal.play(1, card("10S")).unwrap();
    deal.play(2, card("QS")).unwrap();
    deal.play(3, card("8S")).unwrap(); // seat 1 wins with 10S
    deal.play(1, card("7H")).unwrap();
    deal.play(2, card("QH")).unwrap();
    deal.play(3, card("JH")).unwrap();
    assert_eq!(deal.legal_moves(0), set("KH"));
    let out = deal.play(0, card("KH")).unwrap();
    assert_eq!(out.completed_trick.unwrap().winner, 0, "KH beats QH");
    assert!(out.deal_finished);
    assert_eq!(deal.base_points(), [60, 0, 0, 0]);
    assert_eq!(
        deal.points(),
        [120, 0, 0, 0],
        "seat 0 is the master: points count double"
    );
}

#[test]
fn la_grande_counts_a_card_for_every_rule_it_hits() {
    let qd = CardSet::single(card("QD"));
    assert_eq!(Contract::DiamondRush.trick_points(qd, 0), 5);
    assert_eq!(Contract::LadiesNight.trick_points(qd, 0), 20);
    assert_eq!(
        Contract::LaGrande.trick_points(qd, 0),
        5 + 20 + 5,
        "diamond + queen + trick"
    );
    assert_eq!(Contract::LaGrande.card_penalty(card("QD")), 25);
    let last = set("KH 8C QD 7D");
    assert_eq!(
        Contract::LaGrande.trick_points(last, 7),
        10 + 60 + 60 + 40 + 20 + 5
    );
    assert_eq!(Contract::LastCall.trick_points(last, 6), 0);
    assert_eq!(Contract::LastCall.trick_points(last, 7), 40);
}

#[test]
fn every_contract_hands_out_exactly_its_points_and_stops_correctly() {
    let mut rng = ChaCha8Rng::seed_from_u64(2026);
    for contract in Contract::ALL.into_iter().filter(|c| c.is_trick_game()) {
        for i in 0..2000 {
            let master = i % 4;
            let mut deal = Deal::new(contract, master, shuffle_and_deal(master, &mut rng));
            random_playout(&mut deal, &mut rng);
            let total: i32 = deal.base_points().iter().sum();
            assert_eq!(
                total,
                deal.expected_base_total(),
                "{contract} handed out {total}"
            );
            for s in 0..4 {
                let mult = if s == master { 2 } else { 1 };
                assert_eq!(deal.points()[s], deal.base_points()[s] * mult);
            }

            let tricks = deal.tricks();
            let last = tricks.last().unwrap().card_set();
            let before: CardSet = tricks[..tricks.len() - 1]
                .iter()
                .map(|t| t.card_set())
                .fold(CardSet::EMPTY, CardSet::union);
            match contract {
                Contract::KillTheKing => {
                    assert!(
                        last.contains(Card::KING_OF_HEARTS),
                        "stops on the trick holding KH"
                    )
                }
                Contract::CursedEight => assert!(last.contains(Card::EIGHT_OF_CLUBS)),
                Contract::DiamondRush if tricks.len() < 8 => {
                    assert_eq!(before.union(last).of_suit(Suit::Diamonds).len(), 8);
                    assert!(
                        before.of_suit(Suit::Diamonds).len() < 8,
                        "stops as soon as the last diamond falls"
                    );
                }
                Contract::LadiesNight if tricks.len() < 8 => {
                    assert_eq!(before.union(last).intersect(CardSet::QUEENS).len(), 4);
                    assert!(before.intersect(CardSet::QUEENS).len() < 4);
                }
                Contract::LastCall | Contract::GreedyHands | Contract::LaGrande => {
                    assert_eq!(tricks.len(), 8, "{contract} always plays all 8 tricks")
                }
                _ => {}
            }
        }
    }
}

fn play_match(seed: u64, config: RuleConfig, bots: &mut [Box<dyn Bot>]) -> Match {
    let mut game = Match::new(seed, config);
    while let Some(seat) = game.current_player() {
        let action = bots[seat].choose(&game.view(seat));
        game.apply(seat, action).unwrap();
    }
    game
}

fn random_bots(seed: u64) -> Vec<Box<dyn Bot>> {
    (0..4)
        .map(|s| Box::new(RandomBot::new(seed * 10 + s)) as Box<dyn Bot>)
        .collect()
}

#[test]
fn a_match_is_32_deals_with_each_master_playing_all_8_games_once() {
    for config in [
        RuleConfig::default(),
        RuleConfig {
            master_sees_hand_before_choosing: false,
            ..RuleConfig::default()
        },
    ] {
        for seed in 0..20 {
            let game = play_match(seed, config.clone(), &mut random_bots(seed));
            assert!(game.is_finished());
            let history = game.history();
            assert_eq!(history.len(), 32);
            for (m, chunk) in history.chunks(8).enumerate() {
                assert!(
                    chunk.iter().all(|d| d.master == m),
                    "masters go 0,1,2,3 clockwise"
                );
                let games: ContractSet = chunk.iter().map(|d| d.contract).collect();
                assert_eq!(games, ContractSet::ALL);
                let base: i32 = chunk.iter().flat_map(|d| d.base_points).sum();
                let expected: i32 = chunk.iter().map(|d| d.expected_base_total()).sum();
                assert_eq!(base, expected, "each deal hands out its points");
                assert!(
                    expected == 490 || chunk.iter().any(|d| d.swept_by.is_some()),
                    "each master's 8 games hand out 640 - 150 base points"
                );
                for d in chunk {
                    for s in 0..4 {
                        let mult = if s == m { 2 } else { 1 };
                        assert_eq!(
                            d.points[s],
                            d.base_points[s] * mult,
                            "the master's points double"
                        );
                    }
                }
            }
            let mut totals = [0; 4];
            for d in history {
                for (s, total) in totals.iter_mut().enumerate() {
                    *total += d.points[s];
                    let reset = matches!(*total, 500 | 1000 | 1500);
                    assert_eq!(d.resets.contains(&s), reset);
                    if reset {
                        *total = 0;
                    }
                }
            }
            assert_eq!(game.totals(), totals);
            assert_eq!(game.current_player(), None);
        }
    }
}

#[test]
fn landing_exactly_on_500_1000_or_1500_goes_back_to_0() {
    use lagrande_core::add_points;
    let mut totals = [460, 980, 1440, 495];
    assert_eq!(add_points(&mut totals, [40, 20, 60, 10]), vec![0, 1, 2]);
    assert_eq!(totals, [0, 0, 0, 505], "passing over 500 changes nothing");
    // Coming down onto a reset total counts too; -500 and 2000 do not.
    let mut totals = [600, -300, 1960, 0];
    assert_eq!(add_points(&mut totals, [-100, -200, 40, 0]), vec![0]);
    assert_eq!(totals, [0, -500, 2000, 0]);
}

#[test]
fn a_real_match_resets_and_says_so() {
    let mut seen = 0;
    for seed in 0..200 {
        let mut bots = random_bots(seed);
        let mut game = Match::new(seed, RuleConfig::default());
        let mut before = game.totals();
        while let Some(seat) = game.current_player() {
            let action = bots[seat].choose(&game.view(seat));
            for event in game.apply(seat, action).unwrap() {
                if let Event::DealEnded {
                    points,
                    totals,
                    resets,
                    ..
                } = event
                {
                    for s in resets {
                        assert!(matches!(before[s] + points[s], 500 | 1000 | 1500));
                        assert_eq!(totals[s], 0);
                        assert_eq!(game.totals()[s], 0);
                        seen += 1;
                    }
                    before = totals;
                }
            }
        }
    }
    assert!(seen > 0, "200 random matches include some resets");
}

#[test]
fn recent_points_cover_the_last_three_deals() {
    let mut bots = random_bots(5);
    let mut game = Match::new(5, RuleConfig::default());
    assert_eq!(game.view(0).recent_points, [0; 4]);
    while let Some(seat) = game.current_player() {
        let action = bots[seat].choose(&game.view(seat));
        game.apply(seat, action).unwrap();
        let history = game.history();
        let last = &history[history.len().saturating_sub(3)..];
        let expected: [i32; 4] = std::array::from_fn(|s| last.iter().map(|d| d.points[s]).sum());
        assert_eq!(game.view(0).at_the_table().recent_points, expected);
    }
}

#[test]
fn illegal_actions_are_rejected_without_changing_state() {
    let mut game = Match::new(5, RuleConfig::default());
    assert_eq!(game.phase(), Phase::ChoosingContract);
    assert_eq!(
        game.hand(0).len(),
        8,
        "the master sees the hand before choosing"
    );
    assert_eq!(game.legal_actions().len(), 8);
    let any_card = game.hand(0).lowest().unwrap();
    assert_eq!(
        game.apply(0, Action::PlayCard(any_card)),
        Err(ActionError::WrongPhase {
            phase: Phase::ChoosingContract
        })
    );
    assert_eq!(
        game.apply(1, Action::ChooseContract(Contract::LaGrande)),
        Err(ActionError::NotYourTurn { expected: 0 })
    );
    assert!(game.log().is_empty());

    let events = game
        .apply(0, Action::ChooseContract(Contract::LaGrande))
        .unwrap();
    assert_eq!(
        events[0],
        Event::ContractChosen {
            master: 0,
            contract: Contract::LaGrande
        }
    );
    assert_eq!(game.phase(), Phase::Playing);
    assert!(
        game.remaining_contracts().contains(Contract::LaGrande),
        "a game is crossed off only when its deal ends"
    );
    assert_eq!(game.deal().map(|d| d.contract()), Some(Contract::LaGrande));
}

#[test]
fn a_master_cannot_choose_the_same_game_twice() {
    let mut game = Match::new(9, RuleConfig::default());
    game.apply(0, Action::ChooseContract(Contract::KillTheKing))
        .unwrap();
    let mut rng = ChaCha8Rng::seed_from_u64(1);
    while game.phase() == Phase::Playing {
        let seat = game.current_player().unwrap();
        let a = *game.legal_actions().choose(&mut rng).unwrap();
        game.apply(seat, a).unwrap();
    }
    assert_eq!(game.master(), 0);
    assert_eq!(
        game.apply(0, Action::ChooseContract(Contract::KillTheKing)),
        Err(ActionError::ContractUnavailable {
            contract: Contract::KillTheKing
        })
    );
}

#[test]
fn replaying_the_log_reproduces_the_match() {
    let game = play_match(77, RuleConfig::default(), &mut random_bots(3));
    let replayed = Match::replay(
        game.seed(),
        game.config().clone(),
        game.first_master(),
        game.log(),
    )
    .unwrap();
    assert_eq!(replayed.totals(), game.totals());
    assert_eq!(replayed.history(), game.history());
}

#[test]
fn views_hide_other_hands_and_serialize_to_json() {
    let mut game = Match::new(11, RuleConfig::default());
    game.apply(0, Action::ChooseContract(Contract::DiamondRush))
        .unwrap();
    game.apply(0, game.legal_actions()[0]).unwrap();

    let view = game.view(2);
    assert_eq!(view.hand, game.hand(2));
    assert!(view.legal.is_empty(), "not seat 2's turn");
    let json = serde_json::to_string(&view).unwrap();
    for other in [0, 1, 3] {
        for c in game.hand(other) {
            assert!(!view.hand.contains(c));
        }
    }
    let back: PlayerView = serde_json::from_str(&json).unwrap();
    assert_eq!(back, view);

    let action_json = serde_json::to_string(&Action::PlayCard(card("10H"))).unwrap();
    assert_eq!(action_json, r#"{"type":"play_card","value":"10H"}"#);
    assert_eq!(
        serde_json::to_string(&Action::Pass).unwrap(),
        r#"{"type":"pass"}"#
    );
}

#[test]
fn encoding_has_a_fixed_size_and_a_matching_legal_mask() {
    let mut game = Match::new(3, RuleConfig::default());
    let mut rng = ChaCha8Rng::seed_from_u64(3);
    for _ in 0..200 {
        let Some(seat) = game.current_player() else {
            break;
        };
        let view = game.view(seat);
        assert_eq!(encode(&view).len(), OBS_SIZE);
        let mask = legal_mask(&view);
        assert_eq!(mask.iter().filter(|&&b| b).count(), view.legal.len());
        let a = *view.legal.choose(&mut rng).unwrap();
        assert!(mask[action_index(a)]);
        game.apply(seat, a).unwrap();
    }
    for i in 0..ACTION_SIZE {
        assert_eq!(action_index(action_from_index(i)), i);
    }
}

#[test]
fn cards_revealed_absent_by_play_are_really_absent() {
    // Failing to follow suit (trick games) and passing (Jack's Ladder) both
    // reveal cards a player does not hold. That knowledge must always be true.
    for contract in [Contract::GreedyHands, Contract::JacksLadder] {
        for seed in 0..10 {
            let mut game = Match::new(
                seed,
                RuleConfig {
                    master_sees_hand_before_choosing: false,
                    ..RuleConfig::default()
                },
            );
            game.apply(0, Action::ChooseContract(contract)).unwrap();
            let mut rng = ChaCha8Rng::seed_from_u64(seed);
            while game.phase() == Phase::Playing {
                let seat = game.current_player().unwrap();
                let absent = game.view(seat).known_absent();
                for (s, cards) in absent.iter().enumerate() {
                    assert!(
                        game.hand(s).intersect(*cards).is_empty(),
                        "{contract}: seat {s}"
                    );
                }
                let a = *game.legal_actions().choose(&mut rng).unwrap();
                game.apply(seat, a).unwrap();
            }
        }
    }
}

#[test]
fn heuristic_bot_beats_random_bots() {
    let mut heuristic_total = 0i64;
    let mut random_total = 0i64;
    let n = 60;
    for seed in 0..n {
        let hseat = (seed % 4) as usize;
        let mut bots = random_bots(seed);
        bots[hseat] = Box::new(HeuristicBot::new(seed));
        let game = play_match(seed, RuleConfig::default(), &mut bots);
        for s in 0..4 {
            if s == hseat {
                heuristic_total += game.totals()[s] as i64;
            } else {
                random_total += game.totals()[s] as i64;
            }
        }
    }
    let heuristic_avg = heuristic_total as f64 / n as f64;
    let random_avg = random_total as f64 / (3 * n) as f64;
    assert!(
        heuristic_avg < random_avg * 0.8,
        "heuristic {heuristic_avg:.0} should be well below random {random_avg:.0}"
    );
}

// ---------------------------------------------------------------- Jack's Ladder

#[test]
fn ladder_rows_start_with_a_jack_and_grow_outwards_in_7_to_ace_order() {
    use lagrande_core::deal::ladder_playable;
    assert_eq!(ladder_playable(CardSet::EMPTY), set("JS JH JD JC"));
    assert_eq!(ladder_playable(set("JH")), set("JS JD JC 10H QH"));
    assert_eq!(ladder_playable(set("JH 10H QH")), set("JS JD JC 9H KH"));
    assert_eq!(
        ladder_playable(set("9H 10H JH QH KH AH")),
        set("JS JD JC 8H")
    );
    assert_eq!(
        ladder_playable(set("7H 8H 9H 10H JH QH KH AH")),
        set("JS JD JC")
    );
    assert_eq!(ladder_playable(set("JS 10S 9S 8S 7S")), set("QS JH JD JC"));
}

/// Hands for the Jack's Ladder tests. Seat 0 is master and plays first.
fn ladder_hands() -> [CardSet; 4] {
    [
        set("JH 10H 9H 8H 7H QH KH AH"),
        set("JS 10S 9S 8S 7S QS KS AS"),
        set("JD 10D 9D 8D 7D QD KD AD"),
        set("JC 10C 9C 8C 7C QC KC AC"),
    ]
}

#[test]
fn in_jacks_ladder_you_must_play_if_you_can_and_pass_only_if_you_cannot() {
    let mut hands = ladder_hands();
    // Give seat 1 nothing that can start: swap its Jack of spades for seat 0's 7 of hearts.
    hands[0] = set("JS 10H 9H 8H JH QH KH AH");
    hands[1] = set("7H 10S 9S 8S 7S QS KS AS");
    let mut deal = Deal::new(Contract::JacksLadder, 0, hands);

    assert_eq!(deal.to_play(), Some(0), "the master plays first");
    assert_eq!(
        deal.pass(0),
        Err(PlayError::CannotPass),
        "seat 0 has Jacks to play"
    );
    assert_eq!(
        deal.play(0, card("10H")),
        Err(PlayError::CardDoesNotFit { card: card("10H") })
    );
    deal.play(0, card("JH")).unwrap();

    assert!(
        deal.must_pass(1),
        "seat 1 has no Jack and no card next to J♥"
    );
    assert_eq!(deal.legal_moves(1), CardSet::EMPTY);
    deal.pass(1).unwrap();
    assert_eq!(deal.to_play(), Some(2));
    assert_eq!(deal.moves(), &[(0, Some(card("JH"))), (1, None)]);
}

#[test]
fn in_jacks_ladder_an_ace_earns_another_turn() {
    let mut hands = ladder_hands();
    // Seat 0 holds the whole heart row except the 7, plus the 7 of spades.
    hands[0] = set("JH QH KH AH 10H 9H 8H 7S");
    hands[1] = set("7H 10S 9S 8S JS QS KS AS");
    let mut deal = Deal::new(Contract::JacksLadder, 0, hands);
    // Build hearts up to the King, everyone else playing in between.
    deal.play(0, card("JH")).unwrap();
    deal.play(1, card("JS")).unwrap();
    deal.play(2, card("JD")).unwrap();
    deal.play(3, card("JC")).unwrap();
    deal.play(0, card("QH")).unwrap();
    deal.play(1, card("QS")).unwrap();
    deal.play(2, card("QD")).unwrap();
    deal.play(3, card("QC")).unwrap();
    deal.play(0, card("KH")).unwrap();
    deal.play(1, card("KS")).unwrap();
    deal.play(2, card("KD")).unwrap();
    deal.play(3, card("KC")).unwrap();
    assert_eq!(
        deal.play(0, card("10H")).map(|_| deal.to_play()),
        Ok(Some(1)),
        "an ordinary card passes the turn on"
    );
    deal.play(1, card("AS")).unwrap();
    assert_eq!(
        deal.to_play(),
        Some(1),
        "after an ace the same player goes again"
    );
    deal.play(1, card("10S")).unwrap();
    assert_eq!(deal.to_play(), Some(2));
}

#[test]
fn in_jacks_ladder_an_ace_may_be_held_back_when_it_is_the_only_card_that_fits() {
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
    assert!(deal.must_pass(0), "no Jack, nothing fits");
    deal.pass(0).unwrap();
    deal.play(1, card("JH")).unwrap();
    deal.play(2, card("QH")).unwrap();
    deal.play(3, card("KH")).unwrap();
    assert_eq!(deal.legal_moves(0), set("AH"));
    assert!(!deal.must_pass(0), "the ace fits");
    assert!(deal.may_pass(0), "but an ace may be held back");
    deal.pass(0).unwrap();
    assert_eq!(deal.to_play(), Some(1));
    assert!(!deal.may_pass(1), "Jacks fit, so seat 1 must play");
    assert_eq!(deal.pass(1), Err(PlayError::CannotPass));
}

#[test]
fn jacks_ladder_ends_when_two_players_are_out_and_the_master_scores_double() {
    // Each seat holds one whole suit, so every seat can always play, and the
    // master (seat 0) runs out first.
    let mut deal = Deal::new(Contract::JacksLadder, 0, ladder_hands());
    let mut rng = ChaCha8Rng::seed_from_u64(1);
    random_playout(&mut deal, &mut rng);
    let order = deal.finish_order().to_vec();
    assert_eq!(order.len(), 2, "two players emptied their hands");
    let mut base = [0; 4];
    base[order[0]] = -100;
    base[order[1]] = -50;
    assert_eq!(deal.base_points(), base);
    let mut points = base;
    points[0] *= 2;
    assert_eq!(deal.points(), points, "the master's points count double");
    let still_holding = (0..4).filter(|&s| !deal.hand(s).is_empty()).count();
    assert_eq!(still_holding, 2);
}

#[test]
fn finished_players_are_skipped_and_every_ladder_deal_terminates() {
    let mut rng = ChaCha8Rng::seed_from_u64(77);
    for i in 0..3000 {
        let master = i % 4;
        let mut deal = Deal::new(
            Contract::JacksLadder,
            master,
            shuffle_and_deal(master, &mut rng),
        );
        let mut steps = 0;
        while let Some(seat) = deal.to_play() {
            assert!(
                !deal.hand(seat).is_empty(),
                "a player with no cards never gets a turn"
            );
            let legal: Vec<Card> = deal.legal_moves(seat).iter().collect();
            match legal.choose(&mut rng) {
                Some(&c) => deal.play(seat, c).unwrap(),
                None => deal.pass(seat).unwrap(),
            };
            steps += 1;
            assert!(steps < 500, "the deal must not stall");
        }
        let order = deal.finish_order();
        assert_eq!(order.len(), 2);
        assert_eq!(deal.base_points().iter().sum::<i32>(), -150);
        assert_eq!(deal.base_points()[order[0]], -100);
        assert_eq!(deal.base_points()[order[1]], -50);
        for s in 0..4 {
            let mult = if s == master { 2 } else { 1 };
            assert_eq!(deal.points()[s], deal.base_points()[s] * mult);
        }
    }
}

#[test]
fn the_match_offers_pass_only_when_no_card_fits_or_only_an_ace_does() {
    for seed in 0..30 {
        let mut game = Match::new(seed, RuleConfig::default());
        game.apply(0, Action::ChooseContract(Contract::JacksLadder))
            .unwrap();
        let mut rng = ChaCha8Rng::seed_from_u64(seed);
        while game.phase() == Phase::Playing {
            let seat = game.current_player().unwrap();
            let legal = game.legal_actions();
            let fits = game.deal().unwrap().legal_moves(seat);
            let hand = game.deal().unwrap().hand(seat);
            let only_aces = !fits.is_empty() && fits.iter().all(|c| c.rank() == Rank::Ace);
            if fits.is_empty() {
                assert_eq!(legal, vec![Action::Pass]);
            } else if only_aces && hand.len() > 1 {
                assert!(legal.contains(&Action::Pass));
                assert_eq!(legal.len() as u32, fits.len() + 1);
            } else {
                assert!(!legal.contains(&Action::Pass));
                assert_eq!(legal.len() as u32, fits.len());
            }
            let a = *legal.choose(&mut rng).unwrap();
            game.apply(seat, a).unwrap();
        }
        let summary = game.history().last().unwrap();
        assert_eq!(summary.contract, Contract::JacksLadder);
        assert_eq!(summary.finish_order.len(), 2);
    }
}

#[test]
fn taking_all_32_cards_in_la_grande_scores_minus_100_doubled_for_the_master() {
    // Seat 0 holds every Ace and Ten, leads, and so wins all eight tricks.
    let hands = [
        set("AS 10S AH 10H AD 10D AC 10C"),
        set("KS QS JS 9S KH QH JH 9H"),
        set("KD QD JD 9D KC QC JC 9C"),
        set("8S 7S 8H 7H 8D 7D 8C 7C"),
    ];
    for master in [0, 1] {
        let mut deal = Deal::new(Contract::LaGrande, master, hands);
        // Seat 0 must lead every trick: rotate so the master's play order still
        // starts with seat 0 only when it is master; otherwise force the lead.
        if master != 0 {
            // The master (seat 1) leads trick one with a spade; seat 0 wins it with the Ace.
            deal.play(1, card("9S")).unwrap();
            deal.play(2, deal.legal_moves(2).iter().next().unwrap())
                .unwrap();
            deal.play(3, card("7S")).unwrap();
            deal.play(0, card("AS")).unwrap();
        }
        while let Some(seat) = deal.to_play() {
            let mv = if seat == 0 {
                // Aces first, then Tens: each wins its trick.
                let legal = deal.legal_moves(0);
                legal.iter().max_by_key(|c| c.rank() as u8).unwrap()
            } else {
                deal.legal_moves(seat).iter().next().unwrap()
            };
            deal.play(seat, mv).unwrap();
        }
        assert_eq!(deal.swept_by(), Some(0), "master {master}");
        let expected = if master == 0 { -640 } else { -320 };
        assert_eq!(deal.points(), [expected, 0, 0, 0], "master {master}");
        assert_eq!(deal.base_points(), [-320, 0, 0, 0]);
        assert_eq!(deal.expected_base_total(), -320);
    }

    // The sweep only exists in La Grande: in Greedy Hands it is 40 points.
    let mut deal = Deal::new(Contract::GreedyHands, 0, hands);
    while let Some(seat) = deal.to_play() {
        let legal = deal.legal_moves(seat);
        let mv = if seat == 0 {
            legal.iter().max_by_key(|c| c.rank() as u8).unwrap()
        } else {
            legal.iter().next().unwrap()
        };
        deal.play(seat, mv).unwrap();
    }
    assert_eq!(deal.points(), [80, 0, 0, 0]);
}

#[test]
fn deal_summaries_saved_before_the_sweep_rule_still_load() {
    let summary_json = r#"{"master":0,"contract":"la_grande","initial_hands":[[],[],[],[]],"moves":[],"tricks":[],"finish_order":[],"base_points":[-100,0,0,0],"points":[-200,0,0,0]}"#;
    let d: DealSummary = serde_json::from_str(summary_json).unwrap();
    assert_eq!(
        d.swept_by, None,
        "older summaries without the field still load"
    );
}

#[test]
fn at_the_table_only_the_last_trick_can_be_seen() {
    let mut game = Match::new(5, RuleConfig::default());
    let mut bots: Vec<HeuristicBot> = (0..4).map(|s| HeuristicBot::new(s as u64)).collect();
    let mut checked = 0;
    while let Some(seat) = game.current_player() {
        let full = game.view(0);
        let table = full.at_the_table();
        assert_eq!(table.hand, full.hand);
        assert_eq!(table.tricks_won, full.tricks_won);
        if full.contract.is_some_and(|c| c.is_trick_game()) {
            assert!(table.tricks.len() <= 1);
            assert_eq!(table.tricks.last(), full.tricks.last());
            assert!(table.taken.iter().all(|t| t.is_empty()));
            assert_eq!(table.deal_points, [0; 4]);
            let in_trick: Vec<_> = table.moves.iter().map(|&(s, c)| (s, c.unwrap())).collect();
            assert_eq!(in_trick, full.current_trick);
            assert_eq!(
                full.tricks_won.iter().sum::<u32>() as usize,
                full.tricks.len()
            );
            checked += 1;
        } else {
            assert_eq!(table, full, "nothing is hidden outside trick games");
        }
        let action = bots[seat].choose(&game.view(seat));
        game.apply(seat, action).unwrap();
    }
    assert!(checked > 500);
}

#[test]
fn a_short_match_has_four_games_one_per_master() {
    for seed in 0..40 {
        let mut game = Match::with_first_master(seed, RuleConfig::quick(), 2);
        let mut bots = random_bots(seed);
        let mut changes = 0;
        while let Some(seat) = game.current_player() {
            let view = game.view(seat);
            assert_eq!(view.total_deals, 4);
            // Seven to pick from: Jack's Ladder is for the full match.
            assert_eq!(view.remaining.iter().count(), 7 - view.deals_played);
            let action = bots[seat].choose(&view);
            for event in game.apply(seat, action).unwrap() {
                changes += matches!(event, Event::MasterChanged { .. }) as usize;
            }
        }
        assert_eq!(changes, 3);
        let history = game.history();
        let masters: Vec<_> = history.iter().map(|d| d.master).collect();
        assert_eq!(masters, [2, 3, 0, 1]);
        let games: std::collections::HashSet<_> = history.iter().map(|d| d.contract).collect();
        assert_eq!(games.len(), 4, "no game comes twice");
        let again = Match::replay(seed, RuleConfig::quick(), 2, game.log()).unwrap();
        assert_eq!(again.totals(), game.totals());
    }
    assert_eq!(RuleConfig::default().total_deals(), 32);
}
