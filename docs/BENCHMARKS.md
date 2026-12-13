# Benchmarks

Every number on this page comes from the bot-vs-bot simulator
(`crates/sim`), run on a 4-core Windows PC unless noted. Results are grouped
by question, oldest first within each group. The [summary](#summary) comes
first.

## How to read the tables

- **Points are bad.** Each player's total over a full 32-deal match; lower is
  better. A match hands out about 1,960 points (see [RULES.md](RULES.md)), so
  490 is the average share.
- **Win %**: matches where the bot had the lowest total (ties share the win).
  With four players, **25% is an even match**.
- **± 95%**: the 95% confidence interval of the average. When two intervals do
  not overlap, the gap is real rather than luck.
- **Seats rotate** every match, so no bot keeps a lucky seat. Every match
  plays out in full, including who becomes master.
- Speeds come from the same runs, so they include the game engine as well as
  the bot.

## The bots

| Bot | In the game | How it plays |
|---|---|---|
| `random` | (none) | A random legal move. A floor to measure against |
| `heuristic` | Apprentice | Hand-written rules: duck under the winning card, dump penalty cards when void, and so on. It picks a game by simulating each one 24 times |
| `ismcts:N` | Astronomer (`ismcts:2000`) | Information-Set Monte Carlo Tree Search with N simulations per move (default 1000). It guesses the hidden hands, plays the deal out with the heuristic, and keeps the move that does best |
| `nn:gen1` | Navigator until 6 Dec | A neural network trained to imitate `ismcts:300`. One forward pass per move, no search |
| `nn:gen2` | Navigator until 11 Dec | The same network shape, retrained on the final rules with 4× the data |
| `nn:gen3` | Navigator from 11 Dec | The same shape again, taught by `ismcts:1000` with less noisy value targets |
| `guided:N:PATH` | (not yet) | ISMCTS steered by a network: its policy ranks the moves, its value head replaces the playouts. N simulations per move |

How the networks are trained: [training/README.md](../training/README.md).

## Summary

Results on the current rules (with the 500 / 1000 / 1500 back-to-zero rule),
measured on 11 and 12 December 2026, every bot on the same deals:

| Bot | Against 3 heuristic bots: points | Win % | Time per move |
|---|---|---|---|
| `heuristic` (Apprentice) | about 560 | about 15% | 0.08 ms |
| `nn:gen1` | 347 ± 14 | 46.2% | 1.4 ms |
| `nn:gen2` | 301 ± 15 | 49.9% | 1.4 ms |
| **`nn:gen3` (Navigator)** | **265 ± 14** | **55.0%** | **1.4 ms** |
| `ismcts` (search, 1,000 simulations) | 256 ± 24 (400 matches) | 55.9% | 14 ms |

- **gen3 is the best network so far.** With two gen3 and two gen2 at the
  table, gen3 takes about 42 points less per match (4,000 matches).
- **It has caught up with its teacher.** Against three search bots it wins
  25.0%, exactly an even match, and it moves about 10x faster. gen2 won 21%.
- **Guiding a search with gen3 does not beat gen3 alone yet.** It went from
  clearly worse (gen2) to level. See
  [the gen3 results](#gen3-a-value-head-that-sees-risk-11-december).
- **More search alone barely helps.** 3,000 simulations per move were not
  clearly better than 300, because playouts with the simple heuristic are a
  weak judge of a position.

Win rates here are lower than in the 6 December tables below because the
back-to-zero rule adds luck: compare bots within one table.

## 1. Rule-based baseline: heuristic against random

| Date | Matches | heuristic: points | Win % | random: points |
|---|---|---|---|---|
| 2 Dec (early rules) | 200 | 199 ± 31 | 83.5% | 715–756 |
| 6 Dec (final rules) | 400 | **170 ± 20** | **85.6%** | 734–755 |

The hand-written rules win 5 matches in 6 against random play. Anything
smarter must beat this bot first.

## 2. Search: ISMCTS

### Against three heuristic bots

| Date | Matches | ismcts: points | Win % | heuristic: points |
|---|---|---|---|---|
| 2 Dec, first version | 40 | 450 ± 38 | 60.0% | 662–759 |
| 2 Dec | 400 | 477 ± 15 | 60.2% | 684–703 |
| 2 Dec, bots improved | 60 | 307 ± 42 | 60.0% | 549–657 |
| 6 Dec (final rules) | 200 | **294 ± 33** | **58.5%** | 600–628 |

Search wins about 60% of matches against the heuristic bots, and that has
held through every change to the rules and the bots. The jump in points
between the second and third rows comes from changes made that day: a better
heuristic (which ISMCTS uses for its playouts) and bots that remember the
cards played.

### Does more search help?

All four bots at one table, 200 matches (2 Dec):

| Bot | Points | ± 95% | Win % |
|---|---|---|---|
| `ismcts:3000` | 539 | 23 | 34.0% |
| `ismcts:300` | 556 | 23 | 28.8% |
| `ismcts` (1,000) | 558 | 25 | 35.2% |
| `heuristic` | 907 | 26 | 2.0% |

Ten times more simulations (300 → 3,000) gain about 17 points, and the
intervals overlap. Search beats the heuristic easily, but its strength levels
off fast: each playout finishes the deal with the simple heuristic, so extra
playouts mostly repeat the same weak judgement. This is why the plan is to
guide the search with a trained network rather than to search harder.

## 3. Pipeline check: an untrained network

Before training anything, a network with random weights was run through the
same pipeline, against three random bots (200 matches, 2 Dec):

| Bot | Points | Win % |
|---|---|---|
| untrained network | 628 ± 24 | 29.5% |
| random ×3 | 641–650 | 20.8–25.5% |

As expected, it plays about like random. This shows the file format, loading
and inference all work, so any later gain comes from training.

## 4. Neural networks

### gen1: first network (2 December)

- **Data:** 1,000 self-play matches by `ismcts:300`, about 620,000 decisions.
- **Rules:** early. No Jack's Ladder ace rule, and no La Grande sweep.

| Date | Opponents | Matches | gen1: points | Win % | Opponents: points |
|---|---|---|---|---|---|
| 2 Dec (its own rules) | 3 heuristic | 1,000 | 356 ± 13 | 52.6% | 582–615 |
| 2 Dec (its own rules) | 3 ismcts | 200 | 607 ± 34 | 15.2% | 497–534 |
| 6 Dec (final rules) | 3 heuristic | 400 | 357 ± 20 | 52.2% | 574–611 |
| 6 Dec (final rules) | 3 ismcts | 120 | 560 ± 37 | 11.7% | 419–462 |

gen1 kept its edge over the heuristic bots under the new rules, but it never
saw the ace chains or the sweep. Against search it dropped to 11.7%. That is
why it was retrained.

### gen2: retrained on the final rules (6 December)

**Data:** 4,000 self-play matches by `ismcts:300` (seeds 11–14), 2,512,963
decisions, 164 MB compressed. Generated in 53 minutes on 4 cores.

**Training:** on a Colab T4 GPU, 656,170 parameters (layers 490 → 512 →
512 → 256 → 41 moves + value), 20 epochs of about 11 s each.

| Epoch | train loss | val policy | val value | Agrees with teacher | Value error (pts) |
|---|---|---|---|---|---|
| 1 | 1.1696 | 1.1254 | 0.0190 | 56.5% | 23.8 |
| 2 | 1.1320 | 1.1095 | 0.0175 | 58.9% | 22.8 |
| 3 | 1.1196 | 1.1031 | 0.0161 | 60.0% | 22.7 |
| 4 | 1.1131 | 1.0994 | 0.0157 | 60.2% | 22.5 |
| 5 | 1.1087 | 1.0980 | 0.0153 | 60.3% | 21.5 |
| 6 | 1.1051 | 1.0971 | 0.0151 | 60.9% | 21.3 |
| 7 | 1.1019 | 1.0969 | 0.0153 | 60.9% | 22.0 |
| **8 (kept)** | **1.0988** | **1.0960** | **0.0147** | **61.3%** | **20.8** |
| 9 | 1.0956 | 1.0964 | 0.0144 | 61.6% | 20.7 |
| 10 | 1.0924 | 1.0974 | 0.0144 | 61.2% | 20.7 |
| 12 | 1.0859 | 1.1008 | 0.0142 | 61.6% | 20.3 |
| 14 | 1.0799 | 1.1057 | 0.0142 | 61.6% | 20.3 |
| 16 | 1.0756 | 1.1117 | 0.0140 | 61.6% | 20.3 |
| 18 | 1.0732 | 1.1151 | 0.0141 | 61.7% | 20.2 |
| 20 | 1.0724 | 1.1161 | 0.0141 | 61.7% | 20.3 |

- **Overfitting after epoch 8.** Training loss kept falling while the policy
  loss on held-out data (`val policy`) rose. The network had started to
  memorise these games instead of learning general play. The trainer keeps
  the epoch with the lowest held-out loss, epoch 8 (1.0960 + 0.0147 = 1.1107).
- **61% agreement** with the teacher's top move is in the expected 60–75%
  range. Many positions have several near-equal moves, so 100% is not
  possible.
- **About 20 points of value error:** how far off the network is, on average,
  when it predicts its points in a deal (which range from −640 to +640).

**Results:**

| Test | Matches | gen2 | Win % | Others |
|---|---|---|---|---|
| Against 3 heuristic (Colab, 2 threads) | 400 | **309 ± 23** | **59.5%** | heuristic 567–623 |
| gen2 + gen1 + 2 heuristic | 1,000 | **343 ± 15** | **45.8%** | gen1 385 ± 13 (36.9%), heuristic 672 / 705 |
| 2 gen2 against 2 gen1 | 1,000 | **465 / 466 ± 17** | **31.4% / 27.9%** | gen1 529 / 551 ± 15 (21.6% / 19.1%) |
| Against 3 ismcts | 200 | 514 ± 41 | 19.0% | ismcts 436–478 (22.5–29.5%) |

gen2 beat gen1 in every test, with intervals that do not overlap. It replaced
gen1 as the Navigator bots in the game.

### Network-guided search with gen2 (8 December)

`guided:N` is ISMCTS steered by the network (`crates/core/src/guided.rs`):
- **Priors (PUCT).** The policy ranks the moves at each new position.
- **Leaf values.** The value head predicts every player's points, in one
  batched pass over the four players' views, instead of a heuristic playout.
  `+rollout=W` blends a playout back in.

Each position in the tree is judged from the view its own player would have
of the guessed deal, so the network never sees hidden cards.

60 matches against three `ismcts` (1,000) bots, seed 500 (25% would be equal):

| Bot | Avg points | Win % | Time per move |
|---|---|---|---|
| `nn:gen2` (from the table above, 200 matches) | 514 ± 41 | 19.0% | 1.4 ms |
| `guided:100` (values only) | 556 ± 73 | 20.0% | about 50 ms |
| `guided:100+rollout=0.5` | 513 ± 74 | 22.5% | about 50 ms |
| `guided:100+c=3` | 511 ± 78 | 16.7% | about 50 ms |

**With gen2, search does not beat the network alone.** There are two reasons,
and both are about gen2 itself:
- **The policy is nearly flat.** Its logits stay within about ±0.8, even in
  real positions. That is enough to pick the top move, but as a prior it
  spreads 100 simulations almost evenly over the moves.
- **The value head misses risk.** In Kill the King, with no diamond to follow,
  it sees almost no cost in keeping the K♥ with seven tricks to go (the ignored
  test in `crates/core/tests/ai.rs`). Values are also clamped to the points
  still possible, so a near-zero guess cannot beat a real zero by going
  negative.

So the next gain has to come from a better network. The guided search is ready
for it.

### gen3: a value head that sees risk (11 December)

**Data:** 6,000 self-play matches by `ismcts:1000` (seeds 21-26, about 3.7
million decisions), plus gen2's 2.5 million. **Training:** on Colab, the same
network shape, with the value trained half on the teacher's own estimate
(`--value-mix 0.5 --value-weight 2`) and a sharpened policy
(`--policy-temp 0.5`).

All results below use the current rules. The first group uses seed 9000, the
head-to-heads 9100, and the matches against search 9200.

| Test | Matches | gen3 | Win % | Others |
|---|---|---|---|---|
| Against 3 heuristic | 1,000 | **265 ± 14** | **55.0%** | heuristic 551-585 |
| *gen2, same deals* | 1,000 | 301 ± 15 | 49.9% | heuristic 541-573 |
| 2 gen3 next to each other, 2 gen2 | 2,000 | **404 / 408 ± 12** | **27.2% / 26.9%** | gen2 441 / 446 ± 12 (22.2% / 23.8%) |
| 2 gen3 facing each other, 2 gen2 | 2,000 | **399 / 410 ± 12** | **27.8% / 26.2%** | gen2 454 / 448 ± 13 (22.6% / 23.4%) |
| Against 3 ismcts | 400 | 427 ± 28 | 25.0% | ismcts 405-428 |
| *gen2, same deals* | 400 | 438 ± 27 | 21.0% | ismcts 406-420 |

**The value head now sees the risk gen2 missed.** With gen3, `guided:100`
throws the K♥ away in the Kill the King test (the ignored test in
`crates/core/tests/ai.rs`); with gen2 it still keeps it.

**Guided search is level with the network alone.** 120 matches against three
`ismcts` bots:

| Bot | Avg points | Win % |
|---|---|---|
| `nn:gen3` (400 matches) | 427 ± 28 | 25.0% |
| `guided:100` | 425 ± 49 | 21.2% |
| `guided:100+rollout=0.5` | 415 ± 53 | 26.2% |

With gen2, `guided:100` scored 556 in this test (on the earlier rules). These
intervals are wide, so a small gain could hide in them, but not a big one.

## 5. Speed

Four copies of the same bot at one table, final rules, 4 threads (6 Dec). The
time per move is per thread and includes the game engine.

| Bot | Moves per second (4 threads) | Time per move |
|---|---|---|
| `random` | 699,000 | 0.006 ms |
| `heuristic` | 51,000 | 0.08 ms |
| `nn:gen2` | 2,760 | 1.4 ms |
| `ismcts:300` | 843 | 4.7 ms |
| `ismcts` (1,000) | 288 | 14 ms |

The network is about 10× faster than the search it imitates. Each move takes
about 656,000 multiply-adds. These figures were measured before the 8 December
change to the dot products, which vectorizes them.

## Rule changes

The rules changed while the bots were built, so results from different dates
are not strictly comparable. Compare results run on the same date.

| Date | Change |
|---|---|
| 2 Dec | Jack's Ladder added; first bots and benchmarks; gen1 trained |
| 3 Dec | La Grande sweep (−100); collected piles face down |
| 4 Dec | Jack's Ladder: an ace gives another turn, and may be held back |
| 6 Dec | Sweep raised to −320 (−640 for the master); final rules; gen2 trained |
| 11 Dec | A match total of exactly 500, 1000 or 1500 goes back to 0. gen3's data was made before this rule; the rule does not change how a deal is played or scored |

## What's next

1. **More from the guided search.** gen3 made it level with the network. Try
   more simulations (`guided:400`) and other blends, over enough matches to
   see small gains.
2. **Expert iteration.** Once a setting makes `guided:N` beat `ismcts`, generate
   the next data with it and repeat. Each generation can then beat its teacher.
3. **Faster inference.** The dot products now use eight running sums, so the
   compiler can vectorize them (about 5× faster in the search). The first
   layer could also skip the zero inputs, which are most of them.

## Reproduce

From the repository root, with Rust installed:

```powershell
cargo build --release -p lagrande-sim
```
```powershell
cargo run --release -p lagrande-sim -- --matches 1000 --seed 9000 --bots nn:models/gen3.lgw,heuristic,heuristic,heuristic
```
```powershell
cargo run --release -p lagrande-sim -- --matches 2000 --seed 9100 --bots nn:models/gen3.lgw,nn:models/gen3.lgw,nn:models/gen2.lgw,nn:models/gen2.lgw
```
```powershell
cargo run --release -p lagrande-sim -- --matches 400 --seed 9200 --bots nn:models/gen3.lgw,ismcts,ismcts,ismcts
```
```powershell
cargo run --release -p lagrande-sim -- --matches 120 --seed 9200 --bots guided:100+rollout=0.5:models/gen3.lgw,ismcts,ismcts,ismcts
```

`--seed N` changes the deals; seats rotate automatically.
