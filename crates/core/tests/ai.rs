//! Tests for hidden-hand sampling, deal reconstruction and the ISMCTS bot.

use rand::seq::SliceRandom;
use rand::SeedableRng;
use rand_chacha::ChaCha8Rng;

use lagrande_core::bot::{bot_by_name, Bot};
use lagrande_core::determinize::sample_hidden_hands;
use lagrande_core::ismcts::IsmctsBot;
use lagrande_core::*;

fn card(s: &str) -> Card {
    s.parse().unwrap()
}

fn set(cards: &str) -> CardSet {
    cards.split_whitespace().map(card).collect()
}

/// Steps through random matches and calls `check` at every decision.
fn for_each_decision(matches: u64, mut check: impl FnMut(&Match, Seat, &PlayerView)) {
    for seed in 0..matches {
        let mut game = Match::new(seed, RuleConfig::default());
        let mut rng = ChaCha8Rng::seed_from_u64(seed + 100);
        while let Some(seat) = game.current_player() {
            let view = game.view(seat);
            check(&game, seat, &view);
            let action = *game.legal_actions().choose(&mut rng).unwrap();
            game.apply(seat, action).unwrap();
        }
    }
}

#[test]
fn sampled_hands_agree_with_everything_the_player_has_seen() {
    let mut rng = ChaCha8Rng::seed_from_u64(1);
    for_each_decision(3, |game, seat, view| {
        let absent = view.known_absent();
        for _ in 0..10 {
            let hands = sample_hidden_hands(view, &mut rng);
            assert_eq!(hands[seat], view.hand, "my own hand is never guessed");
            let mut all = view.played_cards();
            for s in 0..NUM_PLAYERS {
                assert_eq!(hands[s].len(), view.hand_sizes[s], "hand sizes are public");
                assert!(all.intersect(hands[s]).is_empty());
                all = all.union(hands[s]);
                assert!(
                    hands[s].intersect(absent[s]).is_empty(),
                    "cards known to be absent are never guessed"
                );
            }
            assert_eq!(all, CardSet::FULL);
            if let Some(contract) = view.contract {
                let deal = Deal::resume(contract, view.master, hands, &view.moves)
                    .expect("a sample always replays legally");
                assert_eq!(deal.to_play(), game.current_player());
            }
        }
    });
}

#[test]
fn resuming_with_the_true_hands_reproduces_the_deal() {
    for_each_decision(3, |game, _seat, view| {
        let Some(real) = game.deal() else { return };
        let hands = [0, 1, 2, 3].map(|s| game.hand(s));
        let copy = Deal::resume(real.contract(), real.master(), hands, real.moves()).unwrap();
        assert_eq!(copy.points(), real.points());
        assert_eq!(copy.taken(), real.taken());
        assert_eq!(copy.tricks(), real.tricks());
        assert_eq!(copy.current_trick(), real.current_trick());
        assert_eq!(copy.to_play(), real.to_play());
        assert_eq!(copy.table(), real.table());
        assert_eq!(copy.finish_order(), real.finish_order());
        assert_eq!(copy.base_points(), real.base_points());
        let seat = real.to_play().unwrap();
        assert_eq!(copy.legal_moves(seat), real.legal_moves(seat));
        assert_eq!(view.contract, Some(real.contract()));
    });
}

/// Builds the view `seat` would get of `deal` (mid-match details are zeroed).
fn view_of(deal: &Deal, seat: Seat) -> PlayerView {
    let to_play = deal.to_play();
    let legal = if to_play == Some(seat) {
        let mut legal: Vec<Action> = deal
            .legal_moves(seat)
            .iter()
            .map(Action::PlayCard)
            .collect();
        if deal.may_pass(seat) {
            legal.push(Action::Pass);
        }
        legal
    } else {
        Vec::new()
    };
    PlayerView {
        seat,
        phase: Phase::Playing,
        master: deal.master(),
        dealer: dealer_for(deal.master()),
        masters_completed: 0,
        deals_played: 0,
        remaining: ContractSet::ALL,
        contract: Some(deal.contract()),
        hand: deal.hand(seat),
        hand_sizes: [0, 1, 2, 3].map(|s| deal.hand(s).len()),
        to_play,
        leader: Some(deal.leader()),
        current_trick: deal.current_trick_plays(),
        tricks: deal.tricks().to_vec(),
        taken: deal.taken(),
        tricks_won: {
            let mut won = [0u32; 4];
            deal.tricks().iter().for_each(|t| won[t.winner] += 1);
            won
        },
        table: deal.table(),
        finished: deal.finish_order().to_vec(),
        moves: deal.moves().to_vec(),
        deal_points: deal.points(),
        totals: [0; 4],
        legal,
    }
}

#[test]
fn ismcts_throws_the_king_of_hearts_onto_someone_elses_trick() {
    // Kill the King. Seat 3 holds KH and has no diamonds; seat 0 leads a diamond.
    let hands = [
        set("AS 7S JH 8C 7D 8D 9D JD"),
        set("10S 9S AH 7H AC 10C QD KD"),
        set("KS QS 10H QH KC 9C AD 10D"),
        set("JS 8S KH 9H 8H QC JC 7C"),
    ];
    let mut deal = Deal::new(Contract::KillTheKing, 0, hands);
    deal.play(0, card("7D")).unwrap();
    deal.play(1, card("QD")).unwrap();
    deal.play(2, card("AD")).unwrap();

    let view = view_of(&deal, 3);
    let mut bot = IsmctsBot::new(7).with_iterations(2000);
    assert_eq!(bot.choose(&view), Action::PlayCard(Card::KING_OF_HEARTS));
}

#[test]
fn ismcts_ducks_under_the_king_when_it_can() {
    // Kill the King. Hearts are led and the King is already on the table:
    // seat 2 holds AH and 7H and must not take the trick with the Ace.
    let hands = [
        set("KH 7S 8S 9S 7D 8D 9D JD"),
        set("8H 9H 10S JS AC 10C QD KD"),
        set("AH 7H KS QS KC 9C AD 10D"),
        set("10H JH QH AS QC JC 7C 8C"),
    ];
    let mut deal = Deal::new(Contract::KillTheKing, 0, hands);
    deal.play(0, card("KH")).unwrap();
    deal.play(1, card("9H")).unwrap();

    let view = view_of(&deal, 2);
    let mut bot = IsmctsBot::new(3).with_iterations(1000);
    assert_eq!(bot.choose(&view), Action::PlayCard(card("7H")));
}

#[test]
fn ismcts_plays_a_whole_match_legally() {
    let mut game = Match::new(12, RuleConfig::default());
    let mut bots: Vec<Box<dyn Bot>> = (0..4)
        .map(|s| bot_by_name("ismcts:40", s).unwrap())
        .collect();
    while let Some(seat) = game.current_player() {
        let action = bots[seat].choose(&game.view(seat));
        game.apply(seat, action).unwrap();
    }
    assert_eq!(
        game.history()
            .iter()
            .flat_map(|d| d.base_points)
            .sum::<i32>(),
        game.history()
            .iter()
            .map(|d| d.expected_base_total())
            .sum::<i32>()
    );
}

#[test]
fn bots_are_built_by_name() {
    for name in ["random", "heuristic", "ismcts", "ismcts:250"] {
        assert!(bot_by_name(name, 0).is_ok(), "{name}");
    }
    for name in [
        "",
        "ismcts:",
        "ismcts:0",
        "ismcts:x",
        "heuristic:5",
        "alpha",
        "nn:",
        "nn:does/not/exist.lgw",
    ] {
        assert!(bot_by_name(name, 0).is_err(), "{name}");
    }
    assert_eq!(
        bot_by_name("ismcts:250", 0).unwrap().name(),
        "ismcts-v2:250"
    );
}

mod neural {
    use std::sync::Arc;

    use lagrande_core::bot::Bot;
    use lagrande_core::encode::{ACTION_SIZE, OBS_SIZE};
    use lagrande_core::nn::{masked_softmax, NeuralBot, PolicyValueNet};
    use lagrande_core::{Match, RuleConfig};

    #[test]
    fn models_round_trip_through_the_lgw_format() {
        let net = PolicyValueNet::random(&[16, 8], 3);
        let bytes = net.to_bytes();
        let back = PolicyValueNet::from_bytes(&bytes).unwrap();
        assert_eq!(back, net);
        let obs: Vec<f32> = (0..OBS_SIZE).map(|i| (i % 3) as f32).collect();
        assert_eq!(back.forward(&obs), net.forward(&obs));
    }

    #[test]
    fn broken_or_mismatched_model_files_are_rejected() {
        let bytes = PolicyValueNet::random(&[8], 1).to_bytes();
        assert!(
            PolicyValueNet::from_bytes(&bytes[..bytes.len() - 1]).is_err(),
            "truncated"
        );
        let mut extra = bytes.clone();
        extra.push(0);
        assert!(
            PolicyValueNet::from_bytes(&extra).is_err(),
            "trailing bytes"
        );
        let mut magic = bytes.clone();
        magic[0] = b'X';
        assert!(PolicyValueNet::from_bytes(&magic).is_err(), "bad magic");
        let mut encoding = bytes.clone();
        encoding[16] = 99; // encoding version field
        let err = PolicyValueNet::from_bytes(&encoding)
            .unwrap_err()
            .to_string();
        assert!(err.contains("encoding"), "{err}");
    }

    #[test]
    fn masked_softmax_puts_all_probability_on_legal_actions() {
        let logits: Vec<f32> = (0..ACTION_SIZE).map(|i| i as f32).collect();
        let mut mask = [false; ACTION_SIZE];
        mask[3] = true;
        mask[5] = true;
        let p = masked_softmax(&logits, &mask);
        assert!((p.iter().sum::<f32>() - 1.0).abs() < 1e-6);
        assert!(p[5] > p[3] && p[3] > 0.0);
        assert_eq!(p.iter().filter(|&&x| x > 0.0).count(), 2);
    }

    #[test]
    fn a_network_bot_plays_a_whole_match_legally() {
        let net = Arc::new(PolicyValueNet::random(&[32], 5));
        for temperature in [0.0, 1.0] {
            let mut bots: Vec<NeuralBot> = (0..4)
                .map(|s| NeuralBot::new(net.clone(), "nn-test", s).with_temperature(temperature))
                .collect();
            let mut game = Match::new(21, RuleConfig::default());
            while let Some(seat) = game.current_player() {
                let action = bots[seat].choose(&game.view(seat));
                game.apply(seat, action).unwrap();
            }
            assert_eq!(
                game.history()
                    .iter()
                    .flat_map(|d| d.base_points)
                    .sum::<i32>(),
                game.history()
                    .iter()
                    .map(|d| d.expected_base_total())
                    .sum::<i32>()
            );
        }
    }
}

#[test]
fn ismcts_plays_jacks_ladder_with_passes() {
    // Seat 1 holds no Jack and nothing near the Jack of hearts, so after seat 0
    // places it, seat 1 must pass; ISMCTS has to return the pass.
    let hands = [
        set("JS 10H 9H 8H JH QH KH AH"),
        set("7H 10S 9S 8S 7S QS KS AS"),
        set("JD 10D 9D 8D 7D QD KD AD"),
        set("JC 10C 9C 8C 7C QC KC AC"),
    ];
    let mut deal = Deal::new(Contract::JacksLadder, 0, hands);
    let view = view_of(&deal, 0);
    let mut bot = IsmctsBot::new(1).with_iterations(300);
    let first = bot.choose(&view);
    assert!(view.legal.contains(&first));
    let Action::PlayCard(card) = first else {
        panic!("seat 0 can play")
    };
    deal.play(0, card).unwrap();
    if deal.must_pass(1) {
        let view = view_of(&deal, 1);
        assert_eq!(view.legal, vec![Action::Pass]);
        assert_eq!(bot.choose(&view), Action::Pass);
    }
}

mod guided {
    use std::sync::Arc;

    use super::*;
    use lagrande_core::encode::OBS_SIZE;
    use lagrande_core::guided::{parse_options, view_in_deal, GuidedBot};
    use lagrande_core::nn::{load_shared, PolicyValueNet};

    #[test]
    fn the_search_sees_exactly_what_each_player_would_see() {
        for_each_decision(2, |game, _, _| {
            let Some(deal) = game.deal() else { return };
            if game.phase() != Phase::Playing {
                return;
            }
            let base = game.view(0);
            for seat in 0..NUM_PLAYERS {
                let mut real = game.view(seat);
                let mut built = view_in_deal(&base, deal, seat);
                // Only the order of the legal moves may differ.
                real.legal.sort_by_key(|a| format!("{a:?}"));
                built.legal.sort_by_key(|a| format!("{a:?}"));
                assert_eq!(built, real);
            }
        });
    }

    #[test]
    fn a_batched_pass_matches_single_passes() {
        let net = PolicyValueNet::random(&[24, 16], 5);
        let obs: Vec<Vec<f32>> = (0..3)
            .map(|k| (0..OBS_SIZE).map(|i| ((i * 7 + k) % 5) as f32 / 4.0).collect())
            .collect();
        for (one, (logits, value)) in obs.iter().zip(net.forward_batch(&obs)) {
            let (l, v) = net.forward(one);
            assert!((v - value).abs() < 1e-5);
            assert!(l.iter().zip(&logits).all(|(a, b)| (a - b).abs() < 1e-5));
        }
    }

    #[test]
    fn options_are_parsed_from_the_name() {
        assert_eq!(parse_options("200").unwrap(), (200, 1.5, 0.0));
        assert_eq!(parse_options("50+c=2+rollout=0.25").unwrap(), (50, 2.0, 0.25));
        assert!(parse_options("0").is_err());
        assert!(parse_options("10+speed=3").is_err());
    }

    #[test]
    fn plays_a_whole_match_legally_even_with_an_untrained_network() {
        let net = Arc::new(PolicyValueNet::random(&[16], 9));
        let mut game = Match::new(21, RuleConfig::default());
        let mut bots: Vec<GuidedBot> = (0..4)
            .map(|s| GuidedBot::new(net.clone(), s).with_simulations(12))
            .collect();
        while let Some(seat) = game.current_player() {
            let action = bots[seat].choose(&game.view(seat));
            game.apply(seat, action).unwrap();
        }
        assert!(game.is_finished());
    }

    #[test]
    fn with_the_trained_network_it_throws_the_king_onto_someone_elses_trick() {
        let Ok(net) = load_shared("../../models/gen2.lgw") else {
            eprintln!("models/gen2.lgw not found: skipped");
            return;
        };
        let hands = [
            set("AS 7S JH 8C 7D 8D 9D JD"),
            set("10S 9S AH 7H AC 10C QD KD"),
            set("KS QS 10H QH KC 9C AD 10D"),
            set("JS 8S KH 9H 8H QC JC 7C"),
        ];
        let mut deal = Deal::new(Contract::KillTheKing, 0, hands);
        deal.play(0, card("7D")).unwrap();
        deal.play(1, card("QD")).unwrap();
        deal.play(2, card("AD")).unwrap();
        let view = view_of(&deal, 3);
        let mut bot = GuidedBot::new(net.clone(), 7).with_simulations(100);
        eprintln!("visits {:?}", GuidedBot::new(net.clone(), 7).with_simulations(100).analyse(&view));
        let (l, v) = net.forward(&lagrande_core::encode::encode(&view));
        eprintln!("value {v} JS {} KH {} 8S {}", l[card("JS").index()], l[Card::KING_OF_HEARTS.index()], l[card("8S").index()]);
        assert_eq!(bot.choose(&view), Action::PlayCard(Card::KING_OF_HEARTS));
    }
}

#[test]
#[ignore]
fn probe_network_outputs() {
    let net = lagrande_core::nn::load_shared("../../models/gen2.lgw").unwrap();
    let mut n = 0;
    for_each_decision(1, |_, _, view| {
        if view.phase != Phase::Playing || view.legal.len() < 3 || n > 12 {
            return;
        }
        n += 1;
        let (l, v) = net.forward(&lagrande_core::encode::encode(view));
        let legal: Vec<f32> = view.legal.iter().map(|&a| l[lagrande_core::encode::action_index(a)]).collect();
        eprintln!("{:?} trick {} value {v:.3} legal logits {:?}", view.contract, view.tricks.len(), legal.iter().map(|x| (x * 100.0).round() / 100.0).collect::<Vec<_>>());
    });
}
