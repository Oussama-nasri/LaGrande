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
   WASM (no bindgen)       native                        native + PyTorch
       │                       │                              │
  client/ (web)          crates/server                  crates/train + training/
  PixiJS + GSAP          rooms of friends, bot seats    ISMCTS self-play data
  React menus            JSON over WebSockets           PyTorch → .lgw networks
  Howler.js sound        local: a small dev server      ──► bots everywhere
                         AWS: API Gateway + Lambda
                              + DynamoDB
```

## Repository layout

| Path | Status | What it is |
|---|---|---|
| `crates/core` | **built** | Rules engine, player views, AI encoding, baseline bots |
| `crates/sim` | **built** | Command-line bot-vs-bot simulator and benchmark |
| `crates/train` | **built** | Self-play training-data generator and model tools |
| `crates/wasm` | **built** | WebAssembly bindings: JSON requests in, JSON replies out, no wasm-bindgen |
| `crates/server` | **built** | Online rooms: pure room logic, an async store interface, and a local WebSocket server |
| `crates/lambda` | **built** | The production server: AWS Lambda with a DynamoDB store (own workspace, builds on Linux) |
| `infra/` | **built** | AWS CDK app: the account stack and one game stack per stage ([deploy guide](DEPLOY.md)) |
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

**Targeting** (`crates/core/src/target.rs`): the bots players meet, offline and
online, are targeting versions (`target:heuristic`, `target:nn`,
`target:ismcts:N`). They also like points to land on the match leader, the best
player of the last 3 games (both from the third game on, like the signs on the
table) and the master. It needs no retraining: the rule-based and network bots
compare their close alternatives over 40 guesses of the hidden hands and switch
only when a target clearly takes more for little cost; the search bot adds the
targets' points to its own reward. Training and benchmarks use the plain bots.

**Tempers.** How a bot shares that attention out is its `Temper`, named by the
prefix: `target:` is even, `hunter:` goes for the leader, `grudge:` for whoever
gave it the most points in the current game (it reads this from the tricks
everybody saw), `trickster:` for the master. The weights add up to about the
same, so tempers are equally strong: over 1,200 rule-based matches the four
averaged 512 to 526 points, each ± 14. The three rivals sit down in that
order, in the browser (`client/src/game/rivals.ts`) and on the server
(`Temper::of_rival`), so a face always plays in character. A bot standing in
for a player who left has the even temper.

## Online play (`crates/server`)

Friends play in **rooms**: one player opens a room and shares its five-letter
code or link, up to three friends join, and bots take the empty seats.

- **Authoritative:** a browser sends an `Action`. The server checks it with
  `Match::apply`, plays the bots' turns that follow, and sends each player
  the steps seen from their own seat (`view(seat).at_the_table()`). Nobody's
  browser ever receives another player's cards.
- **Pure room logic** (`room.rs`): seats, the host, joining, leaving,
  reconnects, the match. No sockets, clock or database: each method changes
  the room and returns the messages to send. The tests drive it directly.
- **Stored as seed + moves:** the engine is deterministic, so a room stores its
  match as `(seed, first master, log)` and replays it to act. A stored room is
  a few kilobytes.
- **Optimistic writes** (`hub.rs`): load the room, change it, save it only if
  its version is unchanged, otherwise run the message again on the fresh room.
  Two players acting at the same moment cannot overwrite each other.
  `MemoryStore` behaves the same as DynamoDB's conditional writes.
- **Reconnects:** joining gives a seat token, kept in the browser. After a
  reload or a dropped network the client sends `rejoin` and gets the match as
  it stands. A player away for 30 seconds can have a bot play for them (the
  others choose); they take the seat back when they return.
- **Faces:** a player's face travels as a short code next to their name. The
  server cannot read it: it only checks that it is at most 40 lowercase letters
  and digits, and the browsers turn anything they do not know into a default.
- **Reactions:** a player's gesture or short line is a number below 32, passed
  to the others in the room and never stored. The browsers hold the words, in
  every language. The server keeps one per player per second.
- **Chat:** a message (`say`) goes to everyone in the room, the writer included,
  so all screens show the same order and the writer's browser knows it arrived.
  The server puts it on one line of at most 140 characters, drops control
  characters, and takes 6 messages per player in 10 seconds (the browser stops
  at 5). The room keeps the last 30 for players who join late or reconnect, and
  they are deleted with it: when everyone has left, or after 24 hours.
  Nobody filters the words. Rooms are private to those who have the code.
- **Pacing:** the server plays bots at once, and each browser animates the
  steps at its own speed. No timers run on the server.
- **Protocol:** `protocol.rs`, mirrored in `client/src/engine/protocol.ts`.
  Game data uses the engine's serde format, the same JSON the offline WASM
  engine returns, so the table code does not care which one it talks to.

**Local development:** `npm run server` (in `client/`) starts
`lagrande-server` on `ws://localhost:8787`, with rooms in memory. It uses
plain threads and synchronous `tungstenite`, because tokio's Windows bindings
need a dlltool that the GNU toolchain lacks on this PC. Nothing in it goes to
production.

**Production on AWS** (`crates/lambda`, `infra/`, [deploy guide](DEPLOY.md)),
serverless so it costs almost nothing when idle and scales on its own:

| Piece | AWS service |
|---|---|
| Web client (static files, WASM, bot model) | S3 + CloudFront |
| Live connections | API Gateway WebSocket API |
| Game server | Lambda in Rust (arm64), calling the same `hub` code |
| Rooms and connection bindings | DynamoDB on demand, conditional writes, TTL deletes old rooms |
| Infrastructure | AWS CDK (TypeScript) |
| Deployment | GitHub Actions with an OIDC role (no stored keys) |
| Monitoring and cost | CloudWatch alarms, AWS Budgets |

- **The store is async** (`hub::Store`) because DynamoDB is. Its futures are
  `Send`, so Lambda's runtime can run them; the local server and the tests
  drive the in-memory store with `pollster`, no runtime needed.
- **DynamoDB, single table:** `ROOM#<code>` holds the room as JSON with a
  `version`; `CONN#<connectionId>` maps a connection to its room and seat.
  Both carry a `ttl`, so DynamoDB deletes abandoned rooms and dead
  connections itself.
- **Replies are batched:** a move and the bot turns after it reach each player
  as one `{"type":"batch"}` message, sent to all players in parallel. A send to
  a connection API Gateway no longer knows counts as that player leaving.
- **Only the game's pages may connect:** `$connect` checks the `Origin`
  header against the stage's CloudFront address.
- **One client build for every stage:** the deployment writes `config.json`
  (the stage's WebSocket address) next to the game, and the client reads it at
  startup.
- **The suggestion box does not touch the game server:** the browser posts it
  straight to the [harness](https://github.com/Oussama-nasri/LaGrande-harness),
  which runs in its own AWS account and accepts messages from the live site only.
  Its address is `feedbackUrl` in `infra/cdk.json`, published in production's
  `config.json`.
- **The bots' network is compiled into the Lambda** (`include_bytes!`), so
  there is no model file to package or download.

## Client (`client/`)

- **PixiJS v8** renders the table (WebGL, with Canvas as a fallback).
- **GSAP** tweens the deal, card play and trick collection.
- **React** handles the lobby, menus and score sheet.
- **Howler.js** plays sound effects from audio sprites.
- **WASM build of the core** (`crates/wasm`) runs in a Web Worker: the full
  engine and bots play offline in the browser, and a thinking bot never freezes
  an animation. The worker speaks the same JSON as the server.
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
7. Online play with friends: rooms, reconnects, bot stand-ins, and its AWS
   deployment as code. *(built)*
8. PyO3 bindings for reinforcement learning, and an evaluation league.
