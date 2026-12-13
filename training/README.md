# Training La Grande's neural bot

The pipeline teaches a neural network to play like the ISMCTS search bot, but
about 10× faster (measured: about 1.4 ms per move against about 14 ms; see
[docs/BENCHMARKS.md](../docs/BENCHMARKS.md)). Each generation can then become the teacher for the next.

```
 ┌──────────────── your PC (Rust, fast) ────────────────┐      ┌──── GPU machine / Colab ────┐
 │ lagrande-train generate  ──►  data/*.lgd.gz          │ ───► │ python train.py             │
 │   ISMCTS self-play, one sample per decision          │      │   PyTorch policy + value    │
 │                                                      │ ◄─── │   → models/genN.lgw (+.pt)  │
 │ lagrande-sim --bots nn:models/genN.lgw,...           │      └─────────────────────────────┘
 │   benchmark against heuristic / ISMCTS bots          │
 └──────────────────────────────────────────────────────┘
```

## What the network learns

Every sample is one real decision (positions with a single legal move are
skipped):

| Field | Meaning |
|---|---|
| `obs` | The player's view encoded as 490 numbers (`crates/core/src/encode.rs`) |
| `policy` | The teacher's move preferences over 41 actions (32 cards + 8 games + pass). For cards: ISMCTS visit counts, normalized. For choosing a game: the game the simulation picked |
| `mask` | Which of the 41 actions were legal |
| `value` | The points this player scored in that deal, master's doubling included, divided by 320. Lower is better: from −2.0 (the master takes all 32 cards in La Grande: −640) to 2.0 (the master takes every point of La Grande without the sweep: +640) |
| `search_value` | Format v3: the points the teacher's search expected this player to score in the deal, on the same scale. The mean over all its simulations. For choosing a game, where no search runs, the outcome is copied |

The network is an MLP (default hidden layers 512-512-256) with two outputs:
- **Policy head:** trained with cross-entropy against the teacher's move preferences, counting legal moves only.
- **Value head:** a plain number, trained with mean squared error against the scaled points
  (`value`, or a blend with `search_value`: `--value-mix`).

The Rust `NeuralBot` plays the policy head only. The guided search
(`guided:N:PATH`, `crates/core/src/guided.rs`) uses both: the policy ranks the
moves to try, and the value head scores positions instead of playouts.

## Training gen3: the short version

**Done on 11 December:** gen3 plays in the game. See
[its results](../docs/BENCHMARKS.md#gen3-a-value-head-that-sees-risk-11-december).

gen2 (6 December) imitates `ismcts:300` well enough to beat the heuristic, but
it cannot guide a search: its policy is nearly flat and its value head misses
risk (see [the guided search results](../docs/BENCHMARKS.md#network-guided-search-with-gen2-8-december)).
gen3 changes the targets, not the network:

- **Value: blended with the teacher's estimate.** Format v3 data adds
  `search_value`, the points the teacher's search expected the player to
  score: the mean over every simulation, so over hundreds of guesses of the
  hidden hands. One outcome is far noisier: the cards just happened to fall
  that way. `--value-mix 0.5` trains on half of each, and `--value-weight 2`
  gives the value as much weight as the policy.
- **Policy: sharpened.** The search spreads its visits to explore.
  `--policy-temp 0.5` squares the visit shares (and renormalizes them), so the
  policy ranks moves clearly enough to steer a search.
- **More data from a stronger teacher.** 6,000 matches by `ismcts:1000`
  (about 3.7 million samples), plus gen2's 2.5 million. gen2's files are
  format v2: they load, with the outcome used for both value targets.

1. **Generate the data on your PC** (about 25 minutes per file on 4 cores,
   about 2.5 hours in all, about 250 MB):
   ```powershell
   foreach ($s in 21..26) { cargo run --release -p lagrande-train -- generate --matches 1000 --teacher ismcts:1000 --seed $s --out data/gen3-s$s.lgd.gz }
   ```
2. **Train in Colab.** Upload `data/gen3-*.lgd.gz` and `data/gen2-*.lgd.gz` to
   `MyDrive/LaGrande/data/`, plus the updated `training/` folder (the trainer
   needs the new flags). Open `training/colab.ipynb`: `NAME` is already
   `'gen3'`, and the Train cell uses the gen3 recipe. Run the cells with a GPU
   runtime. With about 6 million samples, an epoch takes a few minutes on a T4.
3. **Benchmark on your PC.** Download `gen3.lgw` into `models/`, then:
   ```powershell
   cargo run --release -p lagrande-sim -- --matches 400 --bots nn:models/gen3.lgw,nn:models/gen2.lgw,heuristic,heuristic
   ```
   ```powershell
   cargo run --release -p lagrande-sim -- --matches 100 --seed 500 --bots guided:100:models/gen3.lgw,ismcts,ismcts,ismcts
   ```
   ```powershell
   $env:LAGRANDE_TEST_MODEL = "../../models/gen3.lgw"; cargo test --release -p lagrande-core --test ai -- --ignored
   ```
   The first is the head-to-head with gen2. The second is the real test: with
   gen2, `guided:100` scored 556 against three ISMCTS bots (25% wins would be
   equal). The third runs the ignored test, the K♥ dump gen2's values could
   not see, with gen3.
4. **Ship it** if it wins, from `client/`:
   ```powershell
   $env:LAGRANDE_MODEL = "../models/gen3.lgw"; npm run engine
   ```

gen2 was made the same way, with `--teacher ismcts:300`, seeds 11 to 14 and
the default training flags.

The rest of this file explains each step in detail.

## Step 1: generate data (on your PC)

```powershell
cargo run --release -p lagrande-train -- generate --matches 1000 --teacher ismcts:300 --seed 1 --out data/gen0-s1.lgd.gz
```

- On this 4-core PC that's about 1.4 matches per second: 1,000 matches take
  about 15 minutes and give about 620k samples in roughly 35–40 MB (gzipped).
- Use a **different `--seed` for every file**, otherwise you get the same games again.
- Several files are fine: the trainer loads them all. Generating more data is the
  most reliable way to get a stronger network. Aim for 2,000 to 5,000 matches.
- `--teacher ismcts:1000` gives a slightly stronger teacher but runs about 3× slower.
- `--explore 0.03` (the default) plays a random move 3% of the time, so the network
  also sees positions the teacher would never steer into. The recorded target is
  still the teacher's own choice.

## Step 2: train (GPU machine or Google Colab)

**Colab:**
1. Upload the project folder (without `target/`) to Google Drive as `MyDrive/LaGrande`, with the data in `data/`.
2. Open `training/colab.ipynb`, switch the runtime to GPU and run the cells.

**Any machine with Python 3.10+:**

```bash
cd training
pip install -r requirements.txt        # pick the CUDA build of torch from pytorch.org if you have a GPU
python train.py --data '../data/*.lgd.gz' --out ../models/gen1.lgw --epochs 20 --onnx
```

Training prints one line per epoch:

| Column | Meaning |
|---|---|
| `val_policy` | Policy loss on held-out data (lower is better) |
| `agree%` | How often the network's top move equals the teacher's top move. Many positions have several near-equal moves, so 100% is impossible; 60–75% is good |
| `value_err(pts)` | Average error predicting the deal score, in game points |

The best epoch is saved as:
- `gen1.lgw`: what the Rust engine loads.
- `gen1.pt`: the PyTorch checkpoint.
- `gen1.onnx`: only with `--onnx`.

To fine-tune on new data instead of starting over:

```bash
python train.py --data '../data/*.lgd.gz' --resume ../models/gen1.pt --out ../models/gen2.lgw --epochs 10 --lr 3e-4
```

Useful options:

| Option | Default | Effect |
|---|---|---|
| `--hidden` | `512,512,256` | Layer sizes. Bigger is stronger but slower to run |
| `--batch` | `1024` | Batch size |
| `--lr` | `1e-3` | Learning rate |
| `--value-weight` | `1.0` | Weight of the value loss |
| `--device` | auto | `cpu`, `cuda` or `mps` |

## Step 3: evaluate (on your PC)

Copy the `.lgw` file into `models/`, then:

```powershell
cargo run --release -p lagrande-sim -- --matches 1000 --bots nn:models/gen1.lgw,heuristic,heuristic,heuristic
```
```powershell
cargo run --release -p lagrande-sim -- --matches 400 --bots nn:models/gen1.lgw,ismcts,ismcts,ismcts
```

Seats rotate between matches and the table shows 95% error bars. A network that
learned well beats the heuristic bot clearly while playing about 10× faster
than ISMCTS. That makes it the right bot for many simultaneous online tables,
and later for the browser through WASM.

`lagrande-train inspect-model models/gen1.lgw` prints the network's shape and
size.

## File formats

All numbers are little-endian. The formats are versioned. If
`encode::ENCODING_VERSION` changes, old data and models are rejected with a
clear message instead of silently producing a bad bot.

**`.lgd` (data)**, optionally gzipped: a header followed by fixed-size records.

```
header  "LGD1", u32 version=3, u32 obs_size=490, u32 action_size=41, u32 encoding_version=2
record  f32[obs_size] obs, f32[action_size] policy, u8[action_size] mask, f32 value, f32 search_value   (2173 bytes)
```

Version 2 records (gen1 and gen2 data) end after `value` (2169 bytes). The
trainer reads both.

```
```

**`.lgw` (model):** see the comment at the top of `crates/core/src/nn.rs`.
`check_formats.py` verifies both formats against the Rust engine with only the
Python standard library: it writes a fixed network, and `lagrande-train
inspect-model` must print exactly the same numbers.

## Next steps

1. **gen3** with the recipe above. Network-guided search is built and waits
   for a network that can steer it.
2. **Expert iteration:** once `guided:N` beats `ismcts` with gen3, generate the
   next data with the guided search itself and train gen4 on it, then repeat.
3. **PyO3 bindings** for on-policy reinforcement learning (PPO) straight against
   the Rust engine from Python.
