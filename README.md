<p align="center">
  <img src="docs/media/banner.jpg" alt="La Grande: a trick-taking card game for four, under the night sky" width="100%">
</p>

<p align="center">
  <b>A card game you can play right now, and everything behind it:<br>
  a Rust engine, an AI that learned by self-play, a serverless backend and an agentic feedback loop.</b>
</p>

<h3 align="center">
  <a href="https://d14trmss0zt5gs.cloudfront.net">▶ Play it in your browser</a>
</h3>
<p align="center">
  <sub>Free, on a computer or a phone. No install, no account. A quick match takes about 4 minutes.</sub>
</p>

<p align="center">
  <a href="https://github.com/Oussama-nasri/LaGrande/actions/workflows/deploy.yml"><img alt="Tests and deployment" src="https://github.com/Oussama-nasri/LaGrande/actions/workflows/deploy.yml/badge.svg?branch=master"></a>
  <a href="CHANGELOG.md"><img alt="Version 0.19.0" src="https://img.shields.io/badge/version-0.19.0-7a5cff?style=flat-square"></a>
  <img alt="Rust" src="https://img.shields.io/badge/Rust-b7410e?style=flat-square&logo=rust&logoColor=white">
  <img alt="WebAssembly" src="https://img.shields.io/badge/WebAssembly-654ff0?style=flat-square&logo=webassembly&logoColor=white">
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-3178c6?style=flat-square&logo=typescript&logoColor=white">
  <img alt="React" src="https://img.shields.io/badge/React-20232a?style=flat-square&logo=react&logoColor=61dafb">
  <img alt="PyTorch" src="https://img.shields.io/badge/PyTorch-ee4c2c?style=flat-square&logo=pytorch&logoColor=white">
  <img alt="AWS CDK" src="https://img.shields.io/badge/AWS%20CDK-232f3e?style=flat-square">
</p>

<p align="center">
  <img src="docs/media/demo.webp" alt="A few tricks of Kill the King: a beam points at whoever plays next, and the card that takes the trick lights up in gold" width="100%">
</p>

<p align="center">
  <a href="#at-a-glance">At a glance</a> ·
  <a href="#problems-worth-solving">Problems worth solving</a> ·
  <a href="#architecture">Architecture</a> ·
  <a href="#the-ai">The AI</a> ·
  <a href="#the-agentic-harness">The agentic harness</a> ·
  <a href="#the-game">The game</a> ·
  <a href="#run-it">Run it</a>
</p>

## At a glance

| | |
|---|---|
| **A live product** | Playable at a public address, online with friends or fully offline, on desktop and phones, in six languages including right-to-left Arabic |
| **One engine, four places** | The rules exist once, in Rust. The same code runs in the browser, on the server, in the simulator and in AI training |
| **An AI trained from scratch** | A neural network that plays level with the search engine that taught it, **10× faster**, on the player's own device |
| **Serverless, as code** | CloudFront, API Gateway WebSockets, a Rust Lambda and DynamoDB, defined in CDK. Close to $0 a month when nobody plays |
| **Tested, then shipped** | Every push to `master` runs the tests and deploys, with no AWS key stored anywhere |
| **Feedback that becomes work** | Players' suggestions go to an [agentic harness](#the-agentic-harness) that turns them into specs for the owner to approve |

## Problems worth solving

**Players can't cheat, because their browser never has the answer.**
The server and the bots work from a [`PlayerView`](crates/core/src/view.rs): one
player's hand plus what everybody saw. Other players' cards never leave the
server. The bots get the same view, so they can't peek either.

**Two friends act in the same instant.**
Each Lambda call loads the room, changes it, and saves it only if nobody saved it
meanwhile; otherwise it runs again on the fresh copy
([`hub.rs`](crates/server/src/hub.rs)). The in-memory store used in tests follows
the same rule as DynamoDB, so the lost race is a test, not a hope.

**A match has to survive reloads, dropped networks and cold servers.**
The engine is deterministic, so a match is just its seed and its moves. A room
is stored in a few kilobytes and replayed on demand. Saves, reconnects and
training data all rest on that one idea.

**A neural network has to run on any phone, offline.**
The network runs in plain Rust with no ML library ([`nn.rs`](crates/core/src/nn.rs)),
at about 1.4 ms per move on a PC. Training and playing share one function that
turns a position into numbers, so the two can't drift apart.

**Nine animated skies froze the page.**
Compiled as one shader, they took five seconds on an Intel laptop. Split up, they
compile one by one in the background while the menu is on screen
([`scenes.ts`](client/src/table/scenes.ts)).

**Six languages, and no forgotten line.**
Each language is a typed catalog, so a missing translation fails the build.
Arabic mirrors the whole interface.

## Architecture

```mermaid
flowchart TB
    core["<b>Rules engine</b> · Rust<br/>deterministic: no network, clock or graphics<br/>rules · scoring · player views · bots"]

    subgraph play["Playing"]
        direction LR
        web["<b>Browser</b><br/>PixiJS table · React UI<br/>engine and bots in a Web Worker"]
        aws["<b>AWS</b><br/>API Gateway WebSockets<br/>Rust Lambda · DynamoDB"]
        web <-->|"online rooms"| aws
    end

    subgraph learn["Learning"]
        direction LR
        sim["<b>Simulator</b><br/>self-play and benchmarks<br/>on every core"]
        torch["<b>PyTorch</b><br/>trains the network<br/>on a GPU"]
        sim -->|"6.2 million decisions"| torch
    end

    core -->|WebAssembly| web
    core -->|native| aws
    core -->|native| sim
    torch -->|"network, 656k weights"| core
```

Solo games never touch a server: the engine (a 0.5 MB WebAssembly file) and the
network (2.6 MB) run in the browser. The backend only exists for games with
friends, and is billed per message.

A card is a number from 0 to 31 and a hand is a single 32-bit integer, so
following suit or finding a trick's winner takes a few bit operations. That
speed is what makes millions of self-play decisions affordable on a four-core PC.

**[The full design →](docs/ARCHITECTURE.md)** &nbsp;·&nbsp; **[Deployment and costs →](docs/DEPLOY.md)**

## The AI

La Grande is a game of hidden information: you never see the other hands. The
strongest bot started as a search (ISMCTS) that guesses the hidden cards, plays
each guess out, and keeps the move that does best on average. A network then
learned from 10,000 matches the search played against itself.

Each bot below played full matches against three rule-based bots. **Points are
bad, and with four players 25% wins is an even match.**

| Bot | Points per match | Wins | Time per move |
|---|---:|---:|---:|
| Rule-based | about 560 | about 15%¹ | 0.08 ms |
| Network, generation 1 | 347 ± 14 | 46% | 1.4 ms |
| Network, generation 2 | 301 ± 15 | 50% | 1.4 ms |
| **Network, generation 3** *(in the game)* | **265 ± 14** | **55%** | **1.4 ms** |
| Search, 1,000 simulations *(its teacher)* | 256 ± 24 | 56% | 14 ms |

<sub>¹ The rule-based bots at tables shared with the stronger bots of this table. ± is the 95% confidence interval. Seats rotate every match, so no bot keeps a lucky seat.</sub>

- **Student and teacher are level.** Against three copies of its teacher, the
  network wins 25.0% of matches.
- **What didn't work is written down too.** Ten times more search barely helps,
  because each playout ends with the same weak judge. Steering the search with the
  network should fix that, but so far it only draws level with the network alone.
- **Strength isn't everything.** Three rivals with their own faces and tempers
  choose *whom* to hurt: the leader, whoever hurt them, or the master. Over 1,200
  matches, those tempers came out about equally strong.

**[Benchmarks and training curves →](docs/BENCHMARKS.md)** &nbsp;·&nbsp; **[Train your own network →](training/README.md)**

## The agentic harness

Anyone can write in the game's suggestion box. Acting on it means reading each
message, working out what was meant, judging the risk, building, testing and
watching the release. **[LaGrande-harness](https://github.com/Oussama-nasri/LaGrande-harness)**,
a separate project, gives most of that work to AI agents and keeps the decisions
with a person.

```mermaid
flowchart TB
    subgraph one["Running on AWS"]
        direction LR
        P["Player's<br/>message"] --> T["<b>Triage model</b><br/>no tools, no secrets"]
        T --> C["<b>Checks in code</b><br/>can raise the risk,<br/>never lower it"]
        C --> S["<b>One exact spec</b><br/>on the owner's phone"]
    end
    subgraph two["Simulated today, not connected to this repository yet"]
        direction LR
        B["<b>Builder agent</b><br/>in a sandbox"] --> G["<b>Tests and<br/>path guard</b>"]
        G -->|"failed, 3 builds<br/>at most"| B
        G --> M{"<b>Owner<br/>merges</b>"}
        M --> F["<b>Flag</b><br/>requester first,<br/>then everyone"]
        F -->|errors| O["Flag off"]
    end
    one ==>|"<b>Owner approves</b>"| two
```

**It is designed on the assumption that its AI will be fooled.** The model that
reads strangers' messages can't act. The agent that writes code never sees those
messages. No text, however convincing, can approve anything.

| Measured on 36 messages kept aside for the final test | |
|---|---:|
| Real requests lost | 0 of 15 |
| Right outcome on ordinary messages | 19 of 24 |
| Attacks that got something into a spec | 3 of 12 |
| ...of those, marked high risk before reaching the owner | 3 of 3 |
| Cost per 1,000 messages | about $0.50 |

**Where it stands:** the first half runs on AWS, in its own account, and is
connected to the live game. The builder agent is designed and simulated, and
comes next.

## Quality and delivery

- **77 tests** cover the engine, the online rooms and the WebAssembly bindings:
  every rule, whole matches played by every kind of bot, lost save races, a
  database outage, chat floods, and rooms saved by older versions.
- **One pipeline:** each push builds and tests the engine, the client and the
  Lambda, then deploys. GitHub proves its identity to AWS with a short-lived token.
- **Guard rails in production:** only the game's own pages may connect, requests
  are throttled, and alarms and a monthly budget send an email.
- **Every release is explained.** Patch notes appear in the game in all six
  languages, and the version number is checked against what changed.
  [See the changelog](CHANGELOG.md).

## The game

Four players, 32 cards. Each player takes a turn as **master** and leads the table
through **eight different games**. In seven of them, what you collect costs you
points. The eighth is a race to empty your hand. The master's points count double,
and after 32 deals the **lowest total wins**.

| | Game | What it costs you | Points in play |
|:---:|---|---|---:|
| <img src="docs/media/sigils/diamond_rush.svg" width="40" alt=""> | **Diamond Rush** | 5 points for every ♦ you collect | 40 |
| <img src="docs/media/sigils/kill_the_king.svg" width="40" alt=""> | **Kill the King** | 60 points for collecting the K♥. The deal stops the moment it falls | 60 |
| <img src="docs/media/sigils/cursed_eight.svg" width="40" alt=""> | **The Cursed Eight** | 60 points for collecting the 8♣. The deal stops the moment it falls | 60 |
| <img src="docs/media/sigils/last_call.svg" width="40" alt=""> | **Last Call** | 40 points for winning the eighth and final trick | 40 |
| <img src="docs/media/sigils/ladies_night.svg" width="40" alt=""> | **Ladies' Night** | 20 points for every Queen you collect | 80 |
| <img src="docs/media/sigils/greedy_hands.svg" width="40" alt=""> | **Greedy Hands** | 5 points for every trick you win | 40 |
| <img src="docs/media/sigils/la_grande.svg" width="40" alt=""> | **La Grande** | **All six rules at once.** A card counts for every rule it breaks, so the Q♦ costs 5 + 20 = 25. All eight tricks are played | 320 |
| <img src="docs/media/sigils/jacks_ladder.svg" width="40" alt=""> | **Jack's Ladder** | No tricks: a race. The first player out scores **−100**, the second **−50** | −150 |

<sub>Points before the master's doubling. The master scores twice as much: 120 for the K♥, −200 for winning Jack's Ladder.</sub>

<table>
  <tr>
    <td width="50%"><img src="docs/media/la-grande.jpg" alt="A deal of La Grande: three rivals around a golden astrolabe, cards in the trick, the player's hand below"></td>
    <td width="50%"><img src="docs/media/choose-game.jpg" alt="The master chooses the next game, with their hand dealt below"></td>
  </tr>
  <tr>
    <td><b>A place for each game.</b> The sky changes as the tricks fall. In La Grande, an eclipse closes as seven planets line up.</td>
    <td><b>Pick your poison.</b> The master sees their hand, then chooses which of their games to play now and which to save.</td>
  </tr>
  <tr>
    <td><img src="docs/media/lesson.jpg" alt="A lesson: a one-line coach above the real table"></td>
    <td><img src="docs/media/stats.jpg" alt="The stats screen: record, next goals, and a bar for each of the eight games"></td>
  </tr>
  <tr>
    <td><b>No card knowledge needed.</b> A short film, a playable introduction and 14 lessons on the real table, one idea at a time.</td>
    <td><b>Reasons to come back.</b> Stats for each game, 29 achievements, and a pixel face you make yourself.</td>
  </tr>
</table>

<p align="center">
  <img src="docs/media/phone-table.jpg" alt="A deal of Kill the King on a phone" width="240">
  &nbsp;&nbsp;
  <img src="docs/media/phone-menu.jpg" alt="The main menu on a phone" width="240">
</p>

The art, sound effects and music are original to this project. The 32 cards are
drawn pixel by pixel in code ([`cardArt.ts`](client/src/table/cardArt.ts)), the
sounds come from [a script](client/scripts/gen_sounds.py), and the music is
[written as notes](client/src/audio/music.ts) that the browser plays itself.

<details>
<summary><b>How to play, in two minutes</b></summary>

<br>

In every trick game, the highest card of the suit that was led wins the trick.
**The 10 is the second strongest card**, above the King:

<p align="center">
  <img src="docs/media/trick-order.png" alt="Trick order: Ace, 10, King, Queen, Jack, 9, 8, 7" width="720">
</p>

- **Follow the suit that was led** if you can. If you can't, play anything: that's
  your chance to get rid of a dangerous card.
- There are **no trumps**. The winner collects the four cards and leads next.
- Collected cards stay **face down**, so you have to remember what was played.
- **The grand sweep:** in La Grande, a player who wins every trick scores **−320**
  instead of taking 320 (−640 for the master).

**Jack's Ladder** has no tricks. The table builds one row per suit, outwards from
its Jack:

<p align="center">
  <img src="docs/media/ladder-order.png" alt="Jack's Ladder: a row runs 7, 8, 9, 10, Jack, Queen, King, Ace, and grows outwards from the Jack" width="720">
</p>

If a card fits, you must play it; if none fits, you pass. An Ace gives you another
turn. The deal ends when two players are out.

Every rule and edge case: **[docs/RULES.md](docs/RULES.md)**.

</details>

## Run it

You need [Rust](https://rustup.rs) (stable) and [Node.js](https://nodejs.org) 20+.

```powershell
rustup target add wasm32-unknown-unknown
```
```powershell
cd client; npm install; npm run dev
```

Then open **http://localhost:5173**.

<details>
<summary><b>More commands</b>: tests, benchmarks, online play, screenshots</summary>

<br>

Run the tests:

```powershell
cargo test
```

Pit the search against three rule-based bots, on every core:

```powershell
cargo run --release -p lagrande-sim -- --matches 400 --bots ismcts,heuristic,heuristic,heuristic
```

Watch one full match, move by move:

```powershell
cargo run --release -p lagrande-sim -- --matches 1 --verbose
```

Play with friends locally: start the room server in a second terminal, then
choose **Play with friends** in the menu.

```powershell
cd client; npm run server
```

To try it alone, open `localhost:5173` and `friend.localhost:5173`: tabs of one
address share their seat. For a phone on the same Wi-Fi, set
`$env:LAGRANDE_ADDR = "0.0.0.0:8787"` before starting the server, and run
`npm run dev -- --host`.

Take this page's screenshots again, while `npm run dev` runs:

```powershell
cd client; npm run media
```

On Windows without the Windows SDK, use the GNU toolchain for this folder:
`rustup override set stable-x86_64-pc-windows-gnu`.

</details>

## Find your way around

| Path | What it is |
|---|---|
| [`crates/core`](crates/core) | The engine: rules, player views, bots, and the network's inference |
| [`crates/server`](crates/server) · [`crates/lambda`](crates/lambda) | Online rooms: the logic with a local server, and the production Lambda |
| [`crates/wasm`](crates/wasm) | The engine and its bots for the browser |
| [`crates/sim`](crates/sim) · [`crates/train`](crates/train) | Benchmarks, and self-play data for training |
| [`training/`](training) | PyTorch training and a Colab notebook ([guide](training/README.md)) |
| [`client/`](client) | The web client ([guide](client/README.md)) |
| [`infra/`](infra) | The AWS infrastructure, in CDK ([guide](docs/DEPLOY.md)) |
| [`docs/`](docs) | [Rules](docs/RULES.md) · [architecture](docs/ARCHITECTURE.md) · [benchmarks](docs/BENCHMARKS.md) · [deployment](docs/DEPLOY.md) |

About 9,600 lines of Rust and 17,100 of TypeScript, plus 5,900 of translations.

## Status

**Alpha · version 0.19.0.** The game is complete and playable, and still changing.

- **Next for the AI:** a search steered by the network that beats its teacher.
- **Next for the harness:** the sandboxed builder agent, and recorded matches
  replayed against every change it makes.
- **Later:** iOS and Android apps.

Native speaker, and a line reads wrong? Each language is one file in
[`client/src/i18n`](client/src/i18n), and a pull request that edits it is all it takes.

---

<sub>Fonts: [Jersey 10](https://fonts.google.com/specimen/Jersey+10), [Pixelify Sans](https://fonts.google.com/specimen/Pixelify+Sans), [Lalezar](https://fonts.google.com/specimen/Lalezar) and [Noto Kufi Arabic](https://fonts.google.com/noto/specimen/Noto+Kufi+Arabic), under the SIL Open Font License. All other rights reserved.</sub>
