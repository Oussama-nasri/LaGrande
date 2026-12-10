//! Training tools.
//!
//! ```text
//! lagrande-train generate --matches N --out FILE.lgd [--teacher ismcts:300]
//!                         [--seed S] [--threads T] [--explore P]
//! lagrande-train inspect-model FILE.lgw
//! lagrande-train random-model FILE.lgw [--hidden 512,256]
//! ```
//!
//! `generate` plays self-play matches with a search bot at every seat and
//! writes one training sample per real decision. The data format is in
//! `training/README.md` and `training/lagrande_train/data.py`.

use std::fs::File;
use std::io::{BufWriter, Write};
use std::process::ExitCode;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Mutex;
use std::time::Instant;

use flate2::write::GzEncoder;
use flate2::Compression;
use rand::{Rng, SeedableRng};
use rand_chacha::ChaCha8Rng;

use lagrande_core::bot::choose_contract_by_simulation;
use lagrande_core::encode::{
    action_index, encode, legal_mask, ACTION_SIZE, ENCODING_VERSION, OBS_SIZE, POINT_SCALE,
};
use lagrande_core::ismcts::IsmctsBot;
use lagrande_core::nn::PolicyValueNet;
use lagrande_core::{Event, Match, Phase, RuleConfig, NUM_PLAYERS};

const DATA_MAGIC: &[u8; 4] = b"LGD1";
/// v3 adds `search_value`, the teacher's own estimate of the deal's points.
const DATA_VERSION: u32 = 3;

const USAGE: &str = "usage:
  lagrande-train generate --matches N --out FILE.lgd [--teacher ismcts:300] [--seed S] [--threads T] [--explore P]
  lagrande-train inspect-model FILE.lgw
  lagrande-train random-model FILE.lgw [--hidden 512,256]";

/// One decision: what the player saw, what the teacher wanted, how the deal went.
struct Sample {
    obs: Vec<f32>,
    policy: [f32; ACTION_SIZE],
    mask: [bool; ACTION_SIZE],
    seat: usize,
    /// Filled in when the deal ends: this seat's points in the deal (master's
    /// doubling included) divided by `encode::POINT_SCALE`.
    value: f32,
    /// The points the teacher's search expected this seat to score in the
    /// deal, on the same scale. NaN when no search ran (game choice): the
    /// outcome is then copied in when the deal ends.
    search_value: f32,
}

fn write_header(out: &mut impl Write) -> std::io::Result<()> {
    out.write_all(DATA_MAGIC)?;
    for v in [
        DATA_VERSION,
        OBS_SIZE as u32,
        ACTION_SIZE as u32,
        ENCODING_VERSION,
    ] {
        out.write_all(&v.to_le_bytes())?;
    }
    Ok(())
}

fn write_sample(out: &mut impl Write, s: &Sample) -> std::io::Result<()> {
    for v in &s.obs {
        out.write_all(&v.to_le_bytes())?;
    }
    for v in &s.policy {
        out.write_all(&v.to_le_bytes())?;
    }
    out.write_all(&s.mask.map(u8::from))?;
    out.write_all(&s.value.to_le_bytes())?;
    out.write_all(&s.search_value.to_le_bytes())
}

struct GenOptions {
    matches: u64,
    out: String,
    iterations: usize,
    seed: u64,
    threads: usize,
    explore: f64,
}

/// Plays one self-play match and returns its samples.
fn self_play(opts: &GenOptions, match_index: u64) -> Vec<Sample> {
    let seed = opts
        .seed
        .wrapping_mul(0x9E37_79B9)
        .wrapping_add(match_index);
    let mut rng = ChaCha8Rng::seed_from_u64(seed ^ 0xABCD);
    let mut searchers: Vec<IsmctsBot> = (0..NUM_PLAYERS)
        .map(|s| IsmctsBot::new(seed ^ ((s as u64 + 1) << 40)).with_iterations(opts.iterations))
        .collect();
    let mut game = Match::new(seed, RuleConfig::default());
    let mut samples = Vec::new();
    let mut deal_start = 0;

    while let Some(seat) = game.current_player() {
        let view = game.view(seat);
        let action = if view.legal.len() == 1 {
            view.legal[0]
        } else {
            let mut policy = [0f32; ACTION_SIZE];
            let mut search_value = f32::NAN;
            let chosen = if view.phase == Phase::ChoosingContract {
                let a = choose_contract_by_simulation(&view, 48, &mut rng);
                policy[action_index(a)] = 1.0;
                a
            } else {
                let (visits, expected) = searchers[seat].analyse_with_value(&view);
                search_value = expected as f32 / POINT_SCALE;
                let total: u32 = visits.iter().map(|&(_, n)| n).sum();
                for &(action, n) in &visits {
                    policy[action_index(action)] = n as f32 / total as f32;
                }
                visits[0].0
            };
            samples.push(Sample {
                obs: encode(&view),
                policy,
                mask: legal_mask(&view),
                seat,
                value: 0.0,
                search_value,
            });
            // Occasional random moves widen the positions the network learns from.
            // The teacher's target is still recorded for the position itself.
            if rng.gen_bool(opts.explore) {
                view.legal[rng.gen_range(0..view.legal.len())]
            } else {
                chosen
            }
        };

        for event in game
            .apply(seat, action)
            .expect("teacher plays legal actions")
        {
            if let Event::DealEnded { points, .. } = event {
                for s in &mut samples[deal_start..] {
                    s.value = points[s.seat] as f32 / POINT_SCALE;
                    if s.search_value.is_nan() {
                        s.search_value = s.value;
                    }
                }
                deal_start = samples.len();
            }
        }
    }
    samples
}

fn generate(opts: GenOptions) -> Result<(), String> {
    if let Some(dir) = std::path::Path::new(&opts.out).parent() {
        if !dir.as_os_str().is_empty() {
            std::fs::create_dir_all(dir).map_err(|e| format!("{}: {e}", dir.display()))?;
        }
    }
    let file = File::create(&opts.out).map_err(|e| format!("{}: {e}", opts.out))?;
    // Samples are mostly zeros and compress about 30x; `.gz` output is much
    // easier to upload to Colab or another machine.
    let sink: Box<dyn Write + Send> = if opts.out.ends_with(".gz") {
        Box::new(GzEncoder::new(BufWriter::new(file), Compression::default()))
    } else {
        Box::new(BufWriter::new(file))
    };
    let writer = Mutex::new(sink);
    write_header(&mut *writer.lock().unwrap()).map_err(|e| e.to_string())?;

    let next = AtomicU64::new(0);
    let done = AtomicU64::new(0);
    let written = AtomicU64::new(0);
    let start = Instant::now();
    println!(
        "generating {} matches with ismcts:{} on {} threads -> {}",
        opts.matches, opts.iterations, opts.threads, opts.out
    );

    std::thread::scope(|scope| {
        for _ in 0..opts.threads {
            scope.spawn(|| loop {
                let m = next.fetch_add(1, Ordering::Relaxed);
                if m >= opts.matches {
                    return;
                }
                let samples = self_play(&opts, m);
                {
                    let mut w = writer.lock().unwrap();
                    for s in &samples {
                        write_sample(&mut *w, s).expect("write training data");
                    }
                }
                written.fetch_add(samples.len() as u64, Ordering::Relaxed);
                let d = done.fetch_add(1, Ordering::Relaxed) + 1;
                if d.is_multiple_of(10) || d == opts.matches {
                    let secs = start.elapsed().as_secs_f64();
                    println!(
                        "  {d}/{} matches, {} samples, {:.0}s elapsed, ~{:.0}s left",
                        opts.matches,
                        written.load(Ordering::Relaxed),
                        secs,
                        secs / d as f64 * (opts.matches - d) as f64
                    );
                }
            });
        }
    });
    // Dropping the encoder writes the gzip trailer.
    let mut sink = writer.into_inner().unwrap();
    sink.flush().map_err(|e| e.to_string())?;
    drop(sink);
    println!(
        "wrote {} samples to {}",
        written.load(Ordering::Relaxed),
        opts.out
    );
    Ok(())
}

fn parse_generate(args: &[String]) -> Result<GenOptions, String> {
    let mut opts = GenOptions {
        matches: 0,
        out: String::new(),
        iterations: 300,
        seed: 1,
        threads: std::thread::available_parallelism().map_or(1, |n| n.get()),
        explore: 0.03,
    };
    let mut it = args.iter();
    while let Some(arg) = it.next() {
        let mut value = || it.next().cloned().ok_or(format!("{arg} needs a value"));
        match arg.as_str() {
            "--matches" => {
                opts.matches = value()?.parse().map_err(|e| format!("--matches: {e}"))?
            }
            "--out" => opts.out = value()?,
            "--seed" => opts.seed = value()?.parse().map_err(|e| format!("--seed: {e}"))?,
            "--threads" => {
                opts.threads = value()?.parse().map_err(|e| format!("--threads: {e}"))?
            }
            "--explore" => {
                opts.explore = value()?.parse().map_err(|e| format!("--explore: {e}"))?
            }
            "--teacher" => {
                let t = value()?;
                opts.iterations = match t.split_once(':') {
                    Some(("ismcts", n)) => n.parse().map_err(|e| format!("--teacher: {e}"))?,
                    None if t == "ismcts" => lagrande_core::ismcts::DEFAULT_ITERATIONS,
                    _ => return Err(format!("--teacher must be ismcts or ismcts:N, got {t:?}")),
                };
            }
            other => return Err(format!("unknown argument {other}\n{USAGE}")),
        }
    }
    if opts.matches == 0 || opts.out.is_empty() {
        return Err(format!("generate needs --matches and --out\n{USAGE}"));
    }
    if !(0.0..=1.0).contains(&opts.explore) {
        return Err("--explore must be between 0 and 1".into());
    }
    opts.threads = opts.threads.max(1);
    opts.iterations = opts.iterations.max(1);
    Ok(opts)
}

fn inspect_model(path: &str) -> Result<(), String> {
    let net = PolicyValueNet::load(path).map_err(|e| e.to_string())?;
    let shape: Vec<String> = net.trunk.iter().map(|l| l.out_dim.to_string()).collect();
    let params: usize = net
        .trunk
        .iter()
        .chain([&net.policy, &net.value])
        .map(|l| l.weights.len() + l.bias.len())
        .sum();
    println!(
        "{path}: obs {OBS_SIZE} -> [{}] -> policy {ACTION_SIZE} + value",
        shape.join(", ")
    );
    println!("{params} parameters, encoding v{ENCODING_VERSION}");
    // A fixed probe input, so Python and Rust outputs can be compared exactly.
    let probe: Vec<f32> = (0..OBS_SIZE)
        .map(|i| ((i % 7) as f32 - 3.0) / 10.0)
        .collect();
    let (logits, value) = net.forward(&probe);
    let first: Vec<String> = logits.iter().take(5).map(|l| format!("{l:.6}")).collect();
    println!(
        "probe: logits[0..5] = [{}], value = {value:.6}",
        first.join(", ")
    );
    Ok(())
}

fn random_model(args: &[String]) -> Result<(), String> {
    let path = args.first().ok_or(USAGE)?;
    let mut hidden = vec![512, 256];
    if let [_, flag, value] = args {
        if flag != "--hidden" {
            return Err(USAGE.into());
        }
        hidden = value
            .split(',')
            .map(|s| {
                s.trim()
                    .parse::<usize>()
                    .map_err(|e| format!("--hidden: {e}"))
            })
            .collect::<Result<_, _>>()?;
    }
    PolicyValueNet::random(&hidden, 1)
        .save(path)
        .map_err(|e| e.to_string())?;
    println!("wrote a random {hidden:?} network to {path}");
    Ok(())
}

fn main() -> ExitCode {
    let args: Vec<String> = std::env::args().skip(1).collect();
    let result = match args.first().map(String::as_str) {
        Some("generate") => parse_generate(&args[1..]).and_then(generate),
        Some("inspect-model") => args
            .get(1)
            .ok_or(USAGE.to_string())
            .and_then(|p| inspect_model(p)),
        Some("random-model") => random_model(&args[1..]),
        _ => Err(USAGE.to_string()),
    };
    match result {
        Ok(()) => ExitCode::SUCCESS,
        Err(msg) => {
            eprintln!("{msg}");
            ExitCode::FAILURE
        }
    }
}
