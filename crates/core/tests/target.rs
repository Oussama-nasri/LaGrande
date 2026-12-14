//! Bots that go after the leader, the player on form and the master.

use lagrande_core::bot::{bot_by_name, Bot};
use lagrande_core::target::{target_weights, Temper};
use lagrande_core::{Contract, Match, Phase, PlayerView, RuleConfig, TrickRecord};
use rand::{Rng, SeedableRng};
use rand_chacha::ChaCha8Rng;

#[test]
fn weights_follow_the_signs() {
    let mut view = Match::new(1, RuleConfig::default()).view(3);
    view.master = 2;
    view.totals = [10, 50, 80, 90];
    view.recent_points = [40, 0, 20, 30];
    view.deals_played = 1;
    let early = target_weights(&view);
    assert!(
        early[0] == 0.0 && early[1] == 0.0,
        "no signs in games 1 and 2"
    );
    assert!(early[2] > 0.0, "the master always is a target");

    view.deals_played = 2;
    let w = target_weights(&view);
    assert!(w[0] > w[1] && w[1] > w[2] && w[2] > 0.0, "{w:?}");
    view.recent_points = [0, 10, 20, 30];
    assert!(
        target_weights(&view)[0] > w[0],
        "a burning crown counts most"
    );

    view.totals = [90, 50, 80, 10];
    assert_eq!(target_weights(&view)[3], 0.0, "never itself");
    view.totals = [10, 10, 10, 90];
    view.recent_points = [0, 0, 0, 9];
    let tied = target_weights(&view);
    assert_eq!(
        (tied[0], tied[1]),
        (0.0, 0.0),
        "a three-way tie marks nobody"
    );
}

#[test]
fn each_temper_has_its_favourite() {
    let mut view = Match::new(1, RuleConfig::default()).view(3);
    view.master = 2;
    view.totals = [10, 50, 80, 90];
    view.recent_points = [0, 10, 20, 30];
    view.deals_played = 5;
    view.contract = Some(Contract::LadiesNight);

    let hunter = Temper::Hunter.weights(&view);
    let trickster = Temper::Trickster.weights(&view);
    assert!(hunter[0] > 10.0 * hunter[2], "{hunter:?}");
    assert!(trickster[2] > trickster[0], "{trickster:?}");
    assert_eq!(
        Temper::Grudge.weights(&view),
        target_weights(&view),
        "nothing to pay back yet"
    );

    // Seat 1 leads and wins a trick with its own Queen: no grudge of seat 3's.
    // Then seat 1 throws a Queen into a trick of seat 3's.
    let trick = |winner, cards: [&str; 4]| TrickRecord {
        leader: 0,
        cards: cards.iter().map(|c| c.parse().unwrap()).collect(),
        winner,
        points: 20,
    };
    view.tricks = vec![trick(1, ["7S", "QS", "8S", "9S"])];
    assert_eq!(Temper::Grudge.weights(&view), target_weights(&view));
    view.tricks.push(trick(3, ["7H", "QC", "8H", "AH"]));
    let grudge = Temper::Grudge.weights(&view);
    assert!(grudge[1] > grudge[0] && grudge[1] > grudge[2], "{grudge:?}");
    for temper in Temper::ALL {
        let weights = temper.weights(&view);
        assert_eq!(weights[3], 0.0, "{temper:?} never hurts itself");
        assert!(weights.iter().sum::<f64>() <= 1.76, "{temper:?}");
    }
}

/// `view`, as if `seat` led the match and were on form.
fn with_leader(view: &PlayerView, seat: usize) -> PlayerView {
    let mut v = view.clone();
    v.deals_played = v.deals_played.max(2);
    v.totals = [300; 4];
    v.totals[seat] = 100;
    v.recent_points = [60; 4];
    v.recent_points[seat] = 0;
    v
}

/// In the same positions, a player gets more points when the bots see them as
/// the leader than when they see someone else as the leader.
fn hurts_the_leader(bot: &str, matches: u64) {
    let mut rng = ChaCha8Rng::seed_from_u64(5);
    let mut changed = 0;
    let mut extra = 0;
    for seed in 0..matches {
        let mut players: Vec<Box<dyn Bot>> = (0..4)
            .map(|s| bot_by_name("heuristic", seed * 4 + s).unwrap())
            .collect();
        let mut game = Match::new(seed, RuleConfig::default());
        while let Some(seat) = game.current_player() {
            let view = game.view(seat);
            if game.phase() == Phase::Playing && view.legal.len() > 1 && rng.gen_bool(0.25) {
                let a = (seat + rng.gen_range(1..4)) % 4;
                let b = (1..4).map(|d| (seat + d) % 4).find(|&s| s != a).unwrap();
                let choose = |leader| {
                    bot_by_name(bot, seed)
                        .unwrap()
                        .choose(&with_leader(&view, leader))
                };
                let (at_a, at_b) = (choose(a), choose(b));
                if at_a != at_b {
                    changed += 1;
                    let finish = |action| {
                        let mut g = game.clone();
                        let deal = g.history().len();
                        g.apply(seat, action).unwrap();
                        while g.history().len() == deal {
                            let s = g.current_player().unwrap();
                            let action = players_move(&g, s);
                            g.apply(s, action).unwrap();
                        }
                        g.history()[deal].points
                    };
                    let (p, q) = (finish(at_a), finish(at_b));
                    extra += (p[a] - q[a]) + (q[b] - p[b]);
                }
            }
            let action = players[seat].choose(&view);
            game.apply(seat, action).unwrap();
        }
    }
    assert!(changed >= 30, "{bot}: the leader matters ({changed} times)");
    assert!(
        extra as f64 / changed as f64 > 1.0,
        "{bot}: {extra} more points on the leader over {changed} changed moves"
    );
}

fn players_move(game: &Match, seat: usize) -> lagrande_core::Action {
    bot_by_name("heuristic", 0)
        .unwrap()
        .choose(&game.view(seat))
}

#[test]
fn the_heuristic_bot_hurts_the_leader() {
    hurts_the_leader("target:heuristic", 12);
    hurts_the_leader("hunter:heuristic", 12);
}

#[test]
fn the_search_bot_hurts_the_leader() {
    hurts_the_leader("target:ismcts:300", 4);
}

#[test]
fn names() {
    for name in ["target:heuristic", "target:ismcts", "target:ismcts:50"] {
        assert!(bot_by_name(name, 1).unwrap().name().starts_with("target:"));
    }
    for name in ["hunter:heuristic", "grudge:ismcts:50", "trickster:ismcts"] {
        let prefix = name.split(':').next().unwrap();
        assert!(bot_by_name(name, 1).unwrap().name().starts_with(prefix));
    }
    for name in ["target:random", "target:ismcts:0", "target:"] {
        assert!(bot_by_name(name, 1).is_err(), "{name}");
    }
}
