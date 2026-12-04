# La Grande — Architecture

## Core idea

The game rules are written **once**, in Rust, as a pure and deterministic
engine (`lagrande-core`): no I/O, no graphics, no networking, no clock. The
same engine runs in the browser, on the server and in AI training, so every
place plays by exactly the same rules.

```
┌──────────────────────────── lagrande-core (Rust) ────────────────────────────┐
│ cards & card sets · dealing · legal moves · tricks · 7 game scorers          │
│ match flow (masters, game choice) · player views (hidden info removed)       │
│ events · action log + seed (replays) · observation encoding for AI · bots    │
└──────┬───────────────────────┬──────────────────────────────┬────────────────┘
   WASM (wasm-bindgen)     native                        PyO3 bindings
       │                       │                              │
  client/ (web)          crates/server                  training/ (Python)
  PixiJS + GSAP          axum + tokio, WebSockets        PyTorch self-play
  React menus            rooms, matchmaking              ISMCTS / PPO / AlphaZero-style
  Howler.js sound        bot seats ◄───── ONNX models ─── export to ONNX
                         Redis (live rooms, pub/sub)
                         Postgres (accounts, match logs → training data)
```

## Repository layout

| Path | Status | What it is |
|---|---|---|
| `crates/core` | **built** | Rules engine, player views, AI encoding, baseline bots |
| `crates/sim` | **built** | Command-line bot-vs-bot simulator and benchmark |
| `crates/train` | **built** | Self-play training-data generator and model tools |
| `crates/wasm` | **built** | WebAssembly bindings: JSON requests in, JSON replies out, no wasm-bindgen |
| `crates/server` | planned | Authoritative game server (axum + tokio WebSockets) |
| `crates/py` | planned | PyO3 bindings: Python gets the Rust engine at native speed |
| `client/` | **built** | Web client: PixiJS v8 table, GSAP animation, React UI, Howler.js ([guide](../client/README.md)) |
| `training/` | **built** | PyTorch training, `.lgw` and ONNX export, Colab notebook ([guide](../training/README.md)) |

## Engine design (`crates/core`)

- **Cards** are numbers 0–31 (`suit * 8 + strength`), so a hand is a `CardSet`
  bitmask in one `u32`. Following suit, finding the winner and similar checks
  are single bit operations. That speed matters for millions of self-play games.
- **`Deal`** is one small game. It handles both kinds:
  - **Trick games:** 8 tricks, following suit, trick winners, scoring and early stops.
  - **Jack's Ladder:** the four rows on the table, which cards fit, forced
    passes, skipping players who are out, and the end after two players finish.

  Every move (passes included) is logged, and points are kept before and after
  the master's doubling.
- **`Match`** is the full 32-deal game. Its whole interface is:
  - `current_player()`: whose turn it is.
  - `legal_actions()`: what that player may do.
  - `apply(seat, action) -> events`: play a move and get back what happened.
  - `view(seat)`: what one player is allowed to see.

  An action is `ChooseContract(game)`, `PlayCard(card)` or `Pass` (Jack's
  Ladder only, when no card fits). That one action space serves humans, bots
  and the network.
- **Determinism:** a match is fully defined by `(seed, config, first master,
  action log)`. `Match::replay` rebuilds any match from these, which gives
  server persistence, bug reports, spectating and training data from one
  mechanism.
- **Hidden information:** `PlayerView` contains only what that seat may know:
  their own hand, the cards played, who took what, the scores, and the voids
  revealed by play. The server only ever sends views, never the full state.
- **Events** (`CardPlayed`, `TrickCompleted`, `DealEnded`, …) drive the client's
  animations and sounds and the server's broadcasts.
- Everything is `serde`-serializable; JSON on the wire, and binary later if
  needed.

## AI

All AI implements one trait:

```rust
trait Bot { fn choose(&mut self, view: &PlayerView) -> Action; }
```

A bot sees only a `PlayerView`, exactly like a human, so it cannot cheat and can
be dropped into any seat on the server. Strength grows in stages:

1. **RandomBot**: a legal-move baseline for tests. *(built)*
2. **HeuristicBot**: rule-based card play. It chooses the game by simulating
   possible deals of the unseen cards with its own hand. *(built)*
3. **IsmctsBot**: Information-Set Monte Carlo Tree Search. It is strong
   without any training. *(built: `ismcts.rs`, `determinize.rs`)*
   - **Sampling the hidden hands:** each iteration guesses the other hands so
     that they agree with everything the bot has seen: its own hand, the cards
     played, each player's hand size and the suits they have shown to be void
     in (`determinize::sample_hidden_hands`).
   - **Search:** each guess is replayed into a real `Deal` (`Deal::resume`),
     then one search tree shared by all the guesses is walked with UCB1, which
     only counts moves that are legal in the current guess. The deal is finished
     with the heuristic policy and the result is credited to each player from
     their own point of view.
   - **Strength knob:** iterations per card (`ismcts:N`, default 1000).
   - **Choosing the game:** simulation, the same method as HeuristicBot.
4. **NeuralBot**: a policy/value network that learns to imitate the ISMCTS
   bot. *(built: `nn.rs`, `crates/train`, `training/`)*
   - **Data:** `lagrande-train generate` plays ISMCTS self-play on all cores
     and records each decision: the encoded view, the search's visit
     distribution, the legal moves, and the player's final score in that deal.
   - **Training:** PyTorch trains an MLP with a policy head and a value head
     (`training/train.py`, or `colab.ipynb` on a GPU) and exports a `.lgw` file.
   - **Playing:** `nn.rs` runs the network in plain Rust with no ML library, so
     the same file works on the server, in the simulator and, through WASM, in
     the browser. An ONNX copy is exported too, for ONNX Runtime if a bigger
     network ever needs it.
   - **Next:** the network guides ISMCTS (policy as move priors, value instead
     of rollouts), and generations improve by expert iteration. PPO through
     PyO3 bindings is the alternative.

`encode::encode(view)` turns a view into a fixed-size `f32` vector
(`OBS_SIZE` = 490), and `encode::legal_mask` gives a mask over `ACTION_SIZE` = 41
actions (32 cards + 8 games + pass). Training and inference call the **same Rust
function**, so the features can never drift apart.

Bots are versioned (for example `heuristic-v1`, `nn-2027-01-15`). Difficulty
levels are simply different bots or models. An evaluation league (`crates/sim`
now, Ray-distributed later) compares versions before one is promoted.

## Server (planned)

- **Authoritative:** clients send `Action`s, the server validates them with
  `Match::apply`, and every client receives its own `PlayerView` and the events.
- **Rooms** are small actors (tokio tasks), one per match. Live rooms sit in
  Redis, so several server instances can run behind a load balancer and players
  can reconnect after a drop.
- **Postgres** stores accounts and finished matches as `(seed, config, log)`,
  which is compact, replayable and reused directly as training data.
- **Bot seats** run in the server process. Heavier neural bots can move to a
  separate inference service later without any protocol change.

## Client (`client/`)

- **PixiJS v8** renders the table (WebGL, with Canvas as a fallback).
- **GSAP** tweens the deal, card play and trick collection.
- **React** handles the lobby, menus and score sheet.
- **Howler.js** plays sound effects from audio sprites.
- **WASM build of the core** (`crates/wasm`) runs in a Web Worker: the full
  engine and bots play offline in the browser, and a thinking bot never freezes
  an animation. The worker speaks the same JSON as the future server.
- **Card art and sounds are original:** faces drawn as pixel art in a
  "night arcade observatory" style (`cardArt.ts`), sounds synthesized by `scripts/gen_sounds.py`.
- **Capacitor** wraps the client as iOS/Android apps later.

## Roadmap

1. Core engine and tests. *(done)*
2. Baseline bots and simulator. *(done)*
3. ISMCTS bot and a parallel benchmark that rotates seats. *(done)*
4. Training pipeline: ISMCTS self-play data, PyTorch training, Rust NeuralBot. *(done)*
5. Network-guided ISMCTS and expert iteration (each generation teaches the next).
6. WASM bindings and the web client against local bots. *(done)*
7. Server: rooms, online play, reconnects.
8. PyO3 bindings for reinforcement learning, and an evaluation league.
