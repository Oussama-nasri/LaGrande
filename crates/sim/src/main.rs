//! Bot-vs-bot simulator and benchmark.
//!
//! ```text
//! lagrande-sim [--matches N] [--seed S] [--bots a,b,c,d] [--fixed-seats]
//!              [--threads T] [--hidden-hand] [--verbose]
//! ```
//!
//! Bots: random, heuristic, ismcts, ismcts:N (N search iterations per move),
//! nn:PATH (a trained network). By default the line-up rotates one seat per
//! match, so every bot sits in every seat equally often and seat effects cancel
//! out. Matches run in parallel on all cores. Every match checks the scoring:
//! 1,960 base points handed out, and the master's points doubled.

use std::process::ExitCode;
use std::sync::atomic::{AtomicU64, Ordering};
use std::time::Instant;

use lagrande_core::bot::{bot_by_name, Bot, BOT_NAMES};
use lagrande_core::{Event, Match, RuleConfig, NUM_PLAYERS};

const USAGE: &str = "usage: lagrande-sim [--matches N] [--seed S] [--bots a,b,c,d] [--fixed-seats] [--threads T] [--hidden-hand] [--verbose]";

struct Options {
    matches: u64,
    seed: u64,
    bots: Vec<String>,
    rotate: bool,
    threads: usize,
    hidden_hand: bool,
    verbose: bool,
}

fn parse_args() -> Result<Options, String> {
    let mut opts = Options {
        matches: 100,
        seed: 1,
        bots: ["heuristic", "random", "random", "random"]
            .map(String::from)
            .to_vec(),
        rotate: true,
        threads: std::thread::available_parallelism().map_or(1, |n| n.get()),
        hidden_hand: false,
        verbose: false,
    };
    let mut args = std::env::args().skip(1);
    while let Some(arg) = args.next() {
        let mut value = |name: &str| args.next().ok_or(format!("{name} needs a value"));
        match arg.as_str() {
            "--matches" => {
                opts.matches = value("--matches")?
                    .parse()
                    .map_err(|e| format!("--matches: {e}"))?
            }
            "--seed" => {
                opts.seed = value("--seed")?
                    .parse()
                    .map_err(|e| format!("--seed: {e}"))?
            }
            "--bots" => {
                opts.bots = value("--bots")?
                    .split(',')
                    .map(|s| s.trim().to_string())
                    .collect()
            }
            "--threads" => {
                opts.threads = value("--threads")?
                    .parse()
                    .map_err(|e| format!("--threads: {e}"))?
            }
            "--fixed-seats" => opts.rotate = false,
            "--hidden-hand" => opts.hidden_hand = true,
            "--verbose" => opts.verbose = true,
            "-h" | "--help" => return Err(format!("{USAGE}\nbots: {}", BOT_NAMES.join(", "))),
            other => return Err(format!("unknown argument: {other}\n{USAGE}")),
        }
    }
    if opts.bots.len() != NUM_PLAYERS {
        return Err(format!("--bots needs exactly {NUM_PLAYERS} names"));
    }
    for name in &opts.bots {
        bot_by_name(name, 0)?;
    }
    if opts.verbose {
        opts.threads = 1;
    }
    opts.threads = opts.threads.max(1);
    Ok(opts)
}

fn print_event(event: &Event) {
    match event {
        Event::HandsDealt { master, dealer } => {
            println!("  -- seat {dealer} deals; seat {master} is master")
        }
        Event::ContractChosen { master, contract } => {
            println!("\nseat {master} chooses {contract}")
        }
        Event::CardPlayed { .. } => {}
        Event::Passed { seat } => println!("  seat {seat} passes"),
        Event::PlayerFinished {
            seat,
            place,
            points,
        } => {
            println!("  seat {seat} is out in place {} ({points} pts)", place + 1)
        }
        Event::TookEverything { seat, points } => {
            println!("  seat {seat} took all 32 cards: {points} pts")
        }
        Event::TrickCompleted { trick } => {
            let plays: Vec<String> = trick.plays().map(|(s, c)| format!("{s}:{c}")).collect();
            println!(
                "  {}  -> seat {} takes {} pts",
                plays.join(" "),
                trick.winner,
                trick.points
            );
        }
        Event::DealEnded {
            contract,
            points,
            totals,
            resets,
        } => {
            println!("  {contract} points {points:?}   totals {totals:?}");
            for seat in resets {
                println!("  seat {seat} hit a reset total: back to 0");
            }
        }
        Event::MasterChanged { master } => println!("\n=== seat {master} becomes master ==="),
        Event::MatchEnded { totals, winners } => {
            println!("\nMATCH OVER totals {totals:?} winners {winners:?}")
        }
    }
}

/// Every deal must hand out its contract's base points (1,960 per match, 490
/// per master, unless someone swept La Grande), each seat's score must be its
/// base score doubled for the master, and the totals must add up, going back
/// to 0 from exactly 500, 1000 or 1500.
fn check_scores(game: &Match) {
    for d in game.history() {
        let base: i32 = d.base_points.iter().sum();
        assert_eq!(base, d.expected_base_total(), "{} base points", d.contract);
    }
    for d in game.history() {
        for seat in 0..NUM_PLAYERS {
            let mult = if seat == d.master { 2 } else { 1 };
            assert_eq!(
                d.points[seat],
                d.base_points[seat] * mult,
                "master doubling"
            );
        }
    }
    let mut totals = [0; NUM_PLAYERS];
    for d in game.history() {
        for (seat, total) in totals.iter_mut().enumerate() {
            *total += d.points[seat];
            let reset = matches!(*total, 500 | 1000 | 1500);
            assert_eq!(d.resets.contains(&seat), reset, "resets are recorded");
            if reset {
                *total = 0;
            }
        }
    }
    assert_eq!(totals, game.totals(), "totals are the deals added up");
}

/// Per line-up slot (not per seat) results.
#[derive(Clone, Copy, Default)]
struct Stats {
    points: f64,
    points_sq: f64,
    wins: f64,
}

/// Plays match number `m` and returns results indexed by line-up slot.
fn play_one(
    opts: &Options,
    config: &RuleConfig,
    m: u64,
    decisions: &AtomicU64,
) -> [Stats; NUM_PLAYERS] {
    let match_seed = opts.seed.wrapping_mul(1_000_003).wrapping_add(m);
    let shift = if opts.rotate {
        (m % NUM_PLAYERS as u64) as usize
    } else {
        0
    };
    // Slot i sits in seat (i + shift) % 4.
    let seat_of = |slot: usize| (slot + shift) % NUM_PLAYERS;
    let mut bots: Vec<Option<Box<dyn Bot>>> = (0..NUM_PLAYERS).map(|_| None).collect();
    for (slot, name) in opts.bots.iter().enumerate() {
        let seed = match_seed ^ ((slot as u64 + 1) << 40);
        bots[seat_of(slot)] = Some(bot_by_name(name, seed).expect("validated"));
    }
    let mut bots: Vec<Box<dyn Bot>> = bots
        .into_iter()
        .map(|b| b.expect("every seat filled"))
        .collect();

    let mut game = Match::new(match_seed, config.clone());
    let mut count = 0;
    while let Some(seat) = game.current_player() {
        let action = bots[seat].choose(&game.view(seat));
        let events = game
            .apply(seat, action)
            .expect("bots only play legal actions");
        count += 1;
        if opts.verbose {
            events.iter().for_each(print_event);
        }
    }
    decisions.fetch_add(count, Ordering::Relaxed);

    check_scores(&game);
    let totals = game.totals();
    let leaders = game.leaders();
    let mut out = [Stats::default(); NUM_PLAYERS];
    for (slot, s) in out.iter_mut().enumerate() {
        let seat = seat_of(slot);
        let p = totals[seat] as f64;
        s.points = p;
        s.points_sq = p * p;
        if leaders.contains(&seat) {
            s.wins = 1.0 / leaders.len() as f64;
        }
    }
    out
}

fn main() -> ExitCode {
    let opts = match parse_args() {
        Ok(o) => o,
        Err(msg) => {
            eprintln!("{msg}");
            return ExitCode::FAILURE;
        }
    };
    let config = RuleConfig {
        master_sees_hand_before_choosing: !opts.hidden_hand,
        ..RuleConfig::default()
    };
    let decisions = AtomicU64::new(0);
    let next = AtomicU64::new(0);
    let start = Instant::now();

    let totals: Vec<[Stats; NUM_PLAYERS]> = std::thread::scope(|scope| {
        let workers: Vec<_> = (0..opts.threads)
            .map(|_| {
                scope.spawn(|| {
                    let mut acc = [Stats::default(); NUM_PLAYERS];
                    loop {
                        let m = next.fetch_add(1, Ordering::Relaxed);
                        if m >= opts.matches {
                            return acc;
                        }
                        for (a, s) in acc.iter_mut().zip(play_one(&opts, &config, m, &decisions)) {
                            a.points += s.points;
                            a.points_sq += s.points_sq;
                            a.wins += s.wins;
                        }
                    }
                })
            })
            .collect();
        workers
            .into_iter()
            .map(|w| w.join().expect("worker panicked"))
            .collect()
    });

    let mut stats = [Stats::default(); NUM_PLAYERS];
    for acc in totals {
        for (s, a) in stats.iter_mut().zip(acc) {
            s.points += a.points;
            s.points_sq += a.points_sq;
            s.wins += a.wins;
        }
    }

    let elapsed = start.elapsed().as_secs_f64();
    let n = opts.matches.max(1) as f64;
    println!(
        "\n{} matches, seed {}, seats {}, master sees hand: {}, {} threads",
        opts.matches,
        opts.seed,
        if opts.rotate { "rotating" } else { "fixed" },
        !opts.hidden_hand,
        opts.threads
    );
    println!(
        "{:<6} {:<16} {:>12} {:>10} {:>9}",
        "slot", "bot", "avg points", "± 95%", "win %"
    );
    for (slot, s) in stats.iter().enumerate() {
        let mean = s.points / n;
        let var = (s.points_sq / n - mean * mean).max(0.0);
        let ci = 1.96 * (var / n).sqrt();
        println!(
            "{:<6} {:<16} {:>12.1} {:>10.1} {:>8.1}%",
            slot,
            opts.bots[slot],
            mean,
            ci,
            100.0 * s.wins / n
        );
    }
    let d = decisions.load(Ordering::Relaxed) as f64;
    println!(
        "{:.2}s  ({:.1} matches/s, {:.0} decisions/s)",
        elapsed,
        n / elapsed,
        d / elapsed
    );
    ExitCode::SUCCESS
}
