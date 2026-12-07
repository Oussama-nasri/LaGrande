# La Grande

An online 4-player card game with AI opponents: seven trick-avoidance games
plus Jack's Ladder, a race to empty your hand. Each player is master for all
eight games, and the master's points count double.

- Rules: [docs/RULES.md](docs/RULES.md)
- Architecture and roadmap: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)

## Status

Built and tested:
- The rules engine (`crates/core`).
- Bots: `random`, `heuristic`, `ismcts` (search-based) and `nn:PATH` (a trained network).
- A bot-vs-bot simulator (`crates/sim`).
- The training pipeline: self-play data (`crates/train`) and PyTorch training
  (`training/`). See [training/README.md](training/README.md).
- The web client (`client/`): play in the browser against Apprentice, Navigator (the trained
  network) or Astronomer bots, offline. See [client/README.md](client/README.md).
- Learn to play (main menu): 15 short interactive lessons on the real table, from
  taking a trick to the master's choice. Lessons use their own scripted setups
  (`client/src/game/lessons.ts`, run by `tutor.ts`); real matches always use the engine.
- Stats (main menu): your record, a per-game breakdown against a fair share, and 29
  achievements (`client/src/game/stats.ts`), all kept in the browser.

The online server comes next.

## Requirements

- Rust (stable), installed with [rustup](https://rustup.rs).
- On Windows without the Windows SDK, use the GNU toolchain for this folder:
  `rustup override set stable-x86_64-pc-windows-gnu`.

## Play in the browser

Needs Node.js 20+ and, once, `rustup target add wasm32-unknown-unknown`. From `client/`:

```
npm install
npm run dev
```

Then open http://localhost:5173.

## Commands

Run the tests:

```
cargo test
```

Simulate 1,000 matches (one heuristic bot against three random bots):

```
cargo run --release -p lagrande-sim -- --matches 1000 --bots heuristic,random,random,random
```

Pit the search AI against three heuristic bots. Seats rotate, matches run on all
cores, and `ismcts:N` sets the search iterations per card:

```
cargo run --release -p lagrande-sim -- --matches 400 --bots ismcts,heuristic,heuristic,heuristic
```

Print one full match, move by move:

```
cargo run --release -p lagrande-sim -- --matches 1 --verbose
```
