<p align="center">
  <img src="docs/media/banner.jpg" alt="La Grande: a trick-taking card game for four, under the night sky" width="100%">
</p>

<p align="center">
  <b>Seven games where every point hurts. One race to empty your hand.<br>
  Four masters, thirty-two deals, and a single question: who takes the fewest points?</b>
</p>

<h3 align="center">
  <a href="https://d14trmss0zt5gs.cloudfront.net">▶ Play it now in your browser</a>
</h3>
<p align="center">
  <sub>Free, on a computer or a phone. Nothing to install, no account.</sub>
</p>
<p align="center">
  <sub><b>Alpha · version 0.19.0.</b> The game is complete and playable, but still changing: expect rough edges. <a href="CHANGELOG.md">What changed in each version</a></sub>
</p>

<p align="center">
  <img alt="Status: alpha" src="https://img.shields.io/badge/status-alpha-45d6ff?style=flat-square">
  <img alt="Version 0.19.0" src="https://img.shields.io/badge/version-0.19.0-7a5cff?style=flat-square">
  <img alt="Engine: Rust" src="https://img.shields.io/badge/engine-Rust-b7410e?style=flat-square&logo=rust&logoColor=white">
  <img alt="Runs in the browser: WebAssembly" src="https://img.shields.io/badge/browser-WebAssembly-654ff0?style=flat-square&logo=webassembly&logoColor=white">
  <img alt="Table: PixiJS 8" src="https://img.shields.io/badge/table-PixiJS%208-e72264?style=flat-square">
  <img alt="UI: React and TypeScript" src="https://img.shields.io/badge/UI-React%20%2B%20TypeScript-3178c6?style=flat-square&logo=typescript&logoColor=white">
  <img alt="AI: PyTorch" src="https://img.shields.io/badge/AI-PyTorch-ee4c2c?style=flat-square&logo=pytorch&logoColor=white">
  <img alt="77 tests passing" src="https://img.shields.io/badge/tests-77%20passing-3fe3bf?style=flat-square">
  <img alt="Six languages" src="https://img.shields.io/badge/languages-6-ffc23d?style=flat-square">
</p>

<p align="center">
  <a href="#how-to-play">How to play</a> ·
  <a href="#the-eight-games">The eight games</a> ·
  <a href="#inside-the-game">Inside the game</a> ·
  <a href="#the-ai">The AI</a> ·
  <a href="#the-agentic-harness">The agentic harness</a> ·
  <a href="#under-the-hood">Under the hood</a> ·
  <a href="#play-it-yourself">Play it yourself</a> ·
  <a href="docs/RULES.md">Full rules</a>
</p>

<p align="center">
  <sub><b>Play it in</b> English · Español · Português · Français · Deutsch · العربية</sub>
</p>

<p align="center">
  <img src="docs/media/la-grande.jpg" alt="A deal of La Grande in progress: three opponents around a golden astrolabe, cards in the trick, the player's hand below" width="100%">
</p>

## For engineers, in one minute

| | What is worth a look |
|---|---|
| **[An agentic harness](#the-agentic-harness)** | A second project, [LaGrande-harness](https://github.com/Oussama-nasri/LaGrande-harness), is being built to turn what players write into tested, approved changes to this game. It assumes its AI will be fooled, and limits what a fooled AI can do |
| **[AI trained from scratch](#the-ai)** | A tree search played 10,000 matches against itself, and a neural network learned from it. The network now plays level with its teacher, 10× faster, inside your browser |
| **[One engine everywhere](#under-the-hood)** | The rules exist once, in deterministic Rust. The same code runs in the browser (WebAssembly), on the server, in the simulator and in training |
| **[Live, on infrastructure as code](docs/DEPLOY.md)** | CloudFront, API Gateway WebSockets, a Rust Lambda and DynamoDB, defined in CDK and deployed by GitHub Actions with no stored AWS key |

## What is La Grande?

La Grande is a card game for four players with a 32-card deck. Each player
takes a turn as **master** and leads the table through **eight different
games**. In seven of them, every card you collect costs you points. In the
eighth you race to get rid of your cards first. After 32 deals, the **lowest
total wins**.

**What you get as a player**

- **A story before the rules.** The first time you open the game, a film of
  under a minute plays, with only the cards in it: thirty-two stars, a King of
  Hearts who burns, and why every hand wants to get rid of him. Then, before
  you read a word, you throw that King at a rival and watch him take the 60
  points.
- **No card knowledge needed.** The introduction teaches one idea at a time, in
  three parts: the table and the cards, the words every player uses, and the
  match. A little story makes the order of the cards stick (the 10 jumps over
  the whole royal family), and small tests check it. Each of the eight games
  gets one page and a full round against the bots, and 14 interactive lessons
  cover the rest.
- **Help that steps back as you learn.** Card help on the table frames the
  winning card and shows which of your cards slip under. After a deal, an owl
  names the one round you could have avoided and offers the lesson that fits.
- **Three rivals with faces and tempers**, at three levels of strength, and
  **your own pixel face** to sit at the table with them.
- **Play with friends.** Open a room, share its code or link, and bots fill the
  empty seats. Friends see your face, and a tap on it sends a laugh, a wince or
  a quick line, which each friend reads in their own language. There is a table
  chat too, in the waiting room and during the match.
- **A suggestion box** in the menu: tell the game's maker what to fix or add.
- **Share your night:** after a match, send friends a picture of how it went.
- **Two match lengths:** a quick match of 4 games (about 4 minutes) and the
  Grand Match of 32.
- **Stats and 29 achievements** to keep you coming back.
- **Six languages:** English, Spanish, Portuguese, French, German and Arabic,
  with the whole layout mirrored right to left for Arabic.

**How it is built.** All of it from scratch, in this repository:

- **A rules engine in Rust** that runs everywhere the game does: in the
  browser (through WebAssembly), in the simulator, and in AI training.
- **A pixel-art web client.** It is a night-sky observatory: a living nebula,
  a golden astrolabe for a table, a deck drawn pixel by pixel in code, and
  chiptune music played by the browser itself.
- **AI opponents**, the strongest of them a neural network that learned by
  watching a search engine play 10,000 matches against itself.

Solo games run entirely in your browser, even offline, on a desktop, a tablet
or a phone. Games with friends go through a small room server.

## How to play

### The deck and the trick

Eight cards per suit, 32 in all. In every trick game the highest card of the
suit that was led wins the trick. **The 10 is the second strongest card**,
above the King:

<p align="center">
  <img src="docs/media/trick-order.png" alt="Trick order: Ace, 10, King, Queen, Jack, 9, 8, 7" width="720">
</p>

- You must **follow the suit that was led** if you can. If you can't, play
  anything: that's your chance to get rid of a dangerous card.
- There are **no trumps**. The winner collects the four cards and leads next.
- Collected cards stay **face down**. Only the last trick may be looked at, so
  you have to remember what has been played.

### The match: four masters, eight games each

| | |
|---|---|
| **The master** | The first master is drawn: everyone picks a card, and the highest one wins. The master then plays all eight games, **choosing their order**, deal by deal, after seeing their hand. After eight deals the role passes to the left. |
| **Double or nothing** | **The master's points count double**, penalties and rewards alike. Choosing the right game for the right hand is the heart of the match. |
| **Quick match** | Short on time? Four games, each player master once, every game at most once, and no Jack's Ladder. |
| **The Grand Match** | 4 masters × 8 games = **32 deals**. The lowest total wins. Totals can go below zero, thanks to Jack's Ladder and the grand sweep. Land on **exactly 500, 1000 or 1500** after a deal and your total goes back to 0. |

## The eight games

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

### The grand sweep

In La Grande, a player who wins **every trick, all 32 cards**, doesn't take
the 320 points. They score **−320** instead (**−640** for the master). One
hand can turn the whole match around, if you dare to try.

### Jack's Ladder

Nobody takes tricks here. The four players build one row per suit on the
table, and each row starts with its Jack:

<p align="center">
  <img src="docs/media/ladder-order.png" alt="Jack's Ladder: a row runs 7, 8, 9, 10, Jack, Queen, King, Ace, and grows outwards from the Jack" width="720">
</p>

- Any **Jack** can be laid at any time. After that, a card fits only right
  next to its row's ends: the 10 or Q beside the Jack, then the 9 or K, and so
  on outwards.
- **If a card fits, you must play it.** If none fits, you pass.
- **An Ace gives you another turn.** Aces chain, but they aren't wild: an Ace
  still needs its King on the row. If your only playable cards are Aces, you
  may hold them back, unless an Ace is your last card.
- The deal ends when **two players** are out.

Every rule, with all the edge cases: **[docs/RULES.md](docs/RULES.md)**.

### Four tips from the bots

1. **Duck.** Play just under the card that is winning the trick. You get rid
   of a high card without taking anything.
2. **Empty a suit early.** Once you can't follow suit, every K♥, Queen and 8♣
   in your hand can be dumped on someone else.
3. **Choose your games well.** As master you see your hand before choosing.
   Low cards everywhere? Play La Grande now, while it can't hurt you. Jacks
   and Aces? Save them for Jack's Ladder.
4. **Count the cards.** Piles stay face down, but the game announces when a
   danger is gone ("No more queens"). The bots remember every card played,
   and so should you.

## Inside the game

<table>
  <tr>
    <td width="50%"><img src="docs/media/choose-game.jpg" alt="The master chooses the next game, with their hand dealt below"></td>
    <td width="50%"><img src="docs/media/menu.jpg" alt="The main menu: opponents, speed and the pixel slider"></td>
  </tr>
  <tr>
    <td><b>Pick your poison.</b> As master you see your hand, then choose which of your remaining games to play.</td>
    <td><b>Your table, your way.</b> Pick your opponents and the speed, and turn the pixel slider from crisp to retro.</td>
  </tr>
  <tr>
    <td><img src="docs/media/lesson.jpg" alt="A lesson: a one-line coach above the real table, showing the trick order"></td>
    <td><img src="docs/media/learn.jpg" alt="The lessons map: chapters from your first trick to the master's choice"></td>
  </tr>
  <tr>
    <td><b>Learn by playing.</b> Fourteen short lessons on the real table. A coach gives one line at a time, and you try it right away. Mistakes cost nothing.</td>
    <td><b>From the first trick to the master's choice.</b> Four chapters, each building on the one before.</td>
  </tr>
  <tr>
    <td><img src="docs/media/stats.jpg" alt="The stats screen: record, next goals, a bar for each of the eight games, and results against each kind of opponent"></td>
    <td><img src="docs/media/achievements.jpg" alt="The achievements tab: 29 achievements in six groups, each with a pixel badge"></td>
  </tr>
  <tr>
    <td><b>Know your game.</b> Your record, your next goals, and how you do in each of the eight games compared to a fair share.</td>
    <td><b>29 achievements</b> in three tiers, from <i>Royal Escape</i> (hold the K♥ and never take it) to <i>Absolute Zero</i> (finish a match below zero).</td>
  </tr>
</table>

<p align="center">
  <img src="docs/media/phone-table.jpg" alt="A deal of Kill the King on a phone" width="260">
  &nbsp;&nbsp;
  <img src="docs/media/phone-menu.jpg" alt="The main menu on a phone" width="260">
  <br><sub>The same game, the same table, on a phone.</sub>
</p>


### What makes it feel good

- **A deck drawn in code.** All 32 cards are drawn pixel by pixel at 100 × 140
  in `cardArt.ts`. The court cards are double-headed portraits, each with a
  celestial body: the King's sun, the Queen's moon, the Jack's comet. The Aces
  are ringed planets.
- **A place for each game.** Choosing a game opens its own sky out of the
  astrolabe, and the place changes as the tricks fall: amber crystals light up
  in Diamond Rush's cave, torches burn higher in Kill the King's throne hall,
  sand runs out under Last Call's hourglass, and in La Grande an eclipse closes
  to totality as seven planets line up.
- **The table speaks without words.** A beam from the astrolabe points at
  whoever plays next, the card taking the trick lights up gold, and the winner's
  name flashes as the cards fly to them. A costly card lying in the middle burns
  red, brightest for the K♥ and the 8♣.
- **Juice everywhere.** Cards sway, tilt and land with a punch. Penalty cards
  shake the table, and a grand sweep sets off a celebration. A CRT shader and
  scanlines sit over everything, and you choose how strong they are.
- **Your own face.** Make a pixel portrait of yourself: hair, skin, glasses,
  beard, a banana peel on your head and much more, and one of six characters that decides how you
  take a win or a bad hand. It blinks, thinks, winces and gloats on your plate,
  and friends see it in online rooms. Tap it there to laugh, wince or fume at
  them, or to send a line ("Take that!"), which each friend reads in their own
  language.
- **Three rivals with faces and tempers.** They blink, gloat, sulk, talk back
  (in a small bubble in the bottom corner) and remember who won
  last time:
  - **Nadia, the Hunter.** Cool and precise. She goes after whoever leads.
  - **Karim, the Grudge.** Loud, and keeps a list. Give him points and he gives
    them back.
  - **Sofia, the Trickster.** All smiles, and the master's worst neighbour.

  Their characters change whom they aim at, never how strong they are. That
  you choose, at three levels:

  | | Level | Plays with | Thinks for |
  |---|---|---|---|
  | ★ | **Apprentice** | Hand-written rules | an instant |
  | ★★ | **Navigator** | The trained neural network | about 1 ms |
  | ★★★ | **Astronomer** | A tree search over thousands of possible deals | a moment |

- **Your language, all the way down.** Not just the menus: every lesson, rule,
  achievement and table message is translated, in each language's own card
  vocabulary (*pli* in French, *Stich* in German, *vaza* in Portuguese, *أكلة*
  in Arabic). The grand sweep even gets the name players already use at the
  table: *el gran barrido*, *o capote*, *der Durchmarsch*. The game starts in
  your browser's language and switches instantly, even mid-match. In Arabic the
  whole interface mirrors right to left, the opponents get Arabic names, and
  Arabic text falls back to Lalezar and Noto Kufi Arabic, which download only
  when needed.
- **The little things:** a hint button, a score sheet, save and resume, and
  keyboard shortcuts (`H` hint, `S` scores, `R` rules, `P` pass, `E`
  reactions and `T` chat with friends, `Enter` continue, `Esc` close). Sounds
  are synthesized by a script, so they're as original as
  the art, and the quiet chiptune music is played by the browser itself, with
  a calmer tune at the table, a score of its own for the opening story, and its
  own volume.

## The AI

The bots don't cheat. They see exactly what a player sees, and they remember
every card played, as a sharp player would. From the third game on they also go
after whoever wears the crown or the comet, and they always like to hand points
to the master. They do it to each other just as much as to you.

```mermaid
flowchart LR
    A["Tree search (ISMCTS)<br/>guesses the hidden hands,<br/>plays each move out<br/>hundreds of times"] -->|"10,000 self-play matches<br/>6.2 million decisions"| B["PyTorch<br/>a network learns to<br/>copy the search's moves"]
    B -->|"gen3.lgw<br/>656k weights"| C["Rust engine<br/>one forward pass<br/>per move"]
    C --> D["Your browser<br/>Navigator bots,<br/>offline, through WASM"]
```

Every bot plays full 32-deal matches against **three rule-based bots**. Points
are bad, and with four players **25% wins is an even match**:

| Bot | Points per match | Win % | | Time per move |
|---|---|---|---|---|
| Random moves | about 745 | about 5%¹ | `█▎` | 0.006 ms |
| Rule-based *(Apprentice)* | about 560 | about 15%² | `███▊` | 0.08 ms |
| Neural network gen1 | 347 | 46% | `███████████▌` | 1.4 ms |
| Neural network gen2 | 301 | 50% | `████████████▌` | 1.4 ms |
| **Neural network gen3** *(Navigator)* | **265** | **55%** | `█████████████▊` | **1.4 ms** |
| Tree search, 1,000 simulations *(the teacher)* | 256 | 56% | `██████████████` | 14 ms |

<sub>¹ At a table with one rule-based bot and two other random bots, measured on 6 December 2026. ² The rule-based bots seated against the bots below them. The other rows: current rules, 11 and 12 December 2026.</sub>

- **The network learned by watching search play.** It studied 6.2 million
  decisions from 10,000 self-play matches by the search bot.
- **Each generation is stronger.** gen3 takes about 40 fewer points per match
  than gen2 when they meet at the same table.
- **It has caught up with its teacher.** gen3 wins 25% of matches against three
  search bots, an even match, and moves **10× faster**, fast enough to run in
  your browser. Next, the network has to steer the search well enough to beat
  that teacher.

The table measures the plain bots, without targeting. To try the targeting ones,
put `target:` before a bot's name, as in `target:heuristic`, or a rival's temper:
`hunter:`, `grudge:` or `trickster:`.

**[All benchmarks, training curves and how to reproduce them →](docs/BENCHMARKS.md)**
&nbsp;·&nbsp; **[Train your own network →](training/README.md)**

## The agentic harness

Players notice things its developer never will. Acting on what they say takes
more than writing code: someone has to read each message, work out what was
meant, judge the risk, build it, test it and watch the release.

**[LaGrande-harness](https://github.com/Oussama-nasri/LaGrande-harness)** is a
separate project that gives most of that work to AI agents and keeps the
decisions with a person.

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

The hard part is trust. Anyone on the internet can write feedback, and language
models can be talked into things. So the model that reads players' messages
can't act, the agent that writes code never sees those messages, and no text can
approve anything.

| Measured on 36 messages kept aside for the final test | |
|---|---:|
| Real requests lost | 0 of 15 |
| Right outcome on ordinary messages | 19 of 24 |
| Attacks that got something into a spec | 3 of 12 |
| ...of those, marked high risk before reaching the owner | 3 of 3 |
| Cost per 1,000 messages | about $0.50 |

**Where it stands:** triage runs on AWS, in an account separate from the game's,
and reports to the owner's phone. Players write to it from the suggestion box in
the game's menu. The builder agent comes next.

This game makes a good test bed because its engine is deterministic: a match is
its seed and its moves. The plan is to replay recorded matches against every
change an agent makes, so a change that shifts a single point shows up.

**[Read how it works, with the attacks and the results →](https://github.com/Oussama-nasri/LaGrande-harness)**

## Under the hood

The rules are written **once**, in Rust, as a pure and deterministic engine:
no I/O, no clock, no graphics. A match is fully defined by its seed and its
moves, so any match can be replayed exactly. The same code plays in the
browser, in the simulator and in training.

```mermaid
flowchart TB
    core["<b>lagrande-core</b> (Rust)<br/>cards as 32-bit sets · legal moves · tricks · scoring<br/>match flow · player views without hidden cards · bots · AI encoding"]
    core -->|WebAssembly, in a Web Worker| web["<b>client/</b><br/>PixiJS 8 table · GSAP animation<br/>React UI · Howler sound"]
    core -->|native| sim["<b>crates/sim</b><br/>bot-vs-bot benchmarks<br/>on every core"]
    core -->|native| train["<b>crates/train</b><br/>self-play data"]
    train -->|.lgd files| py["<b>training/</b><br/>PyTorch on a GPU or Colab"]
    py -->|.lgw network| core
```

| Path | What it is |
|---|---|
| [`crates/core`](crates/core) | The rules engine, player views, the bots (random, heuristic, ISMCTS, neural) and the AI's input encoding |
| [`crates/wasm`](crates/wasm) | WebAssembly bindings: the whole engine and its bots, offline in the browser |
| [`crates/server`](crates/server) | Online rooms for friends: the room logic and a local WebSocket server |
| [`crates/lambda`](crates/lambda) | The production server: AWS Lambda with rooms in DynamoDB |
| [`infra/`](infra) | The AWS infrastructure as code (CDK): CloudFront, API Gateway, Lambda, DynamoDB ([deploy guide](docs/DEPLOY.md)) |
| [`crates/sim`](crates/sim) | Bot-vs-bot simulator: seats rotate, matches run on every core, results come with error bars |
| [`crates/train`](crates/train) | Self-play training-data generator and model tools |
| [`training/`](training) | PyTorch training, `.lgw` and ONNX export, and a Colab notebook ([guide](training/README.md)) |
| [`client/`](client) | The web client ([guide](client/README.md)) |
| [`client/src/i18n`](client/src/i18n) | The six languages: one typed catalog per language, so a missing line fails the build |
| [`docs/`](docs) | [Rules](docs/RULES.md), [architecture](docs/ARCHITECTURE.md), [benchmarks](docs/BENCHMARKS.md), [deploying to AWS](docs/DEPLOY.md) |

**About 9,600 lines of Rust and 16,600 of TypeScript, plus 5,900 lines of
translations.** Cards are numbers from
0 to 31, so a hand is a single 32-bit mask, and following suit or finding a
trick's winner is one bit operation. That speed matters when the AI trains on
millions of positions.

## Play it yourself

The quickest way is the [live game](https://d14trmss0zt5gs.cloudfront.net).

To run it on your own computer, you need [Rust](https://rustup.rs) (stable) and
[Node.js](https://nodejs.org) 20+.

```powershell
rustup target add wasm32-unknown-unknown
```
```powershell
cd client; npm install; npm run dev
```

Then open **http://localhost:5173**. `npm run dev` builds the engine to
WebAssembly first. On Windows without the Windows SDK, use the GNU toolchain
for this folder: `rustup override set stable-x86_64-pc-windows-gnu`.

### Play with friends locally

Start the room server in a second terminal, then choose **Play with friends**
in the menu:

```powershell
cd client; npm run server
```

To try it alone, open the game twice from different addresses, such as
`localhost:5173` and `friend.localhost:5173`: tabs of one address share their
saved seat. To play from a phone on the same Wi-Fi, start the server with
`$env:LAGRANDE_ADDR = "0.0.0.0:8787"`, run `npm run dev -- --host`, and open
the address Vite prints.

### More commands

Run the engine's tests:

```powershell
cargo test
```

Pit the search AI against three rule-based bots (seats rotate, every core is
used, and `ismcts:N` sets the simulations per move):

```powershell
cargo run --release -p lagrande-sim -- --matches 400 --bots ismcts,heuristic,heuristic,heuristic
```

Watch one full match, move by move:

```powershell
cargo run --release -p lagrande-sim -- --matches 1 --verbose
```

Refresh every screenshot and image in this README. It plays the game in a
headless Chrome while `npm run dev` runs:

```powershell
cd client; npm run media
```

## Roadmap

- [x] Rules engine with tests, and a bot-vs-bot simulator
- [x] Rule-based and tree-search bots
- [x] Training pipeline and three network generations (gen3 plays in the game)
- [x] Web client: offline play, phones and tablets, lessons, stats and achievements
- [x] Six languages, including right-to-left Arabic
- [x] Play with friends: rooms with codes and links, chat, reconnects, bots in empty seats
- [x] AWS deployment as code: CloudFront, API Gateway WebSockets, Lambda, DynamoDB, deployed by GitHub Actions ([guide](docs/DEPLOY.md))
- [x] The game live on a public address: [play it](https://d14trmss0zt5gs.cloudfront.net)
- [x] **Changes that start with a player:** a suggestion box in the game, connected to
      the [agentic harness](#the-agentic-harness)
- [ ] **Network-guided search:** the network steers the tree search, and each
      generation trains the next, so the AI can go beyond its teacher
- [ ] iOS and Android apps

## Help translate

Each language lives in one file under
[`client/src/i18n`](client/src/i18n): `es.ts`, `pt.ts`, `fr.ts`, `de.ts` and
`ar.ts`, next to the English source `en.ts`. If you're a native speaker and a
line reads wrong, a pull request that edits one file is all it takes. A new
language is one new file: copy `en.ts`, translate it, and add it to the list in
`index.ts`. TypeScript then flags every line you missed.

## Credits

The game, the card art, the sound effects and the music are original to this project.
The cards are drawn in code, the sounds are synthesized by
[`client/scripts/gen_sounds.py`](client/scripts/gen_sounds.py), and the music
is written note by note in
[`client/src/audio/music.ts`](client/src/audio/music.ts). The pixel
fonts are [Jersey 10](https://fonts.google.com/specimen/Jersey+10) and
[Pixelify Sans](https://fonts.google.com/specimen/Pixelify+Sans), with
[Lalezar](https://fonts.google.com/specimen/Lalezar) and
[Noto Kufi Arabic](https://fonts.google.com/noto/specimen/Noto+Kufi+Arabic)
for Arabic, all under the SIL Open Font License. The banner, logo and card strips above are made
from the game's own assets by [`client/press.html`](client/press.html).

All rights reserved.

<p align="center">
  <img src="docs/media/logo.png" alt="La Grande logo" width="160">
  <br>
  <sub>Take as few points as you can.</sub>
</p>

