# Training La Grande's neural bot

The pipeline teaches a neural network to play like the ISMCTS search bot, but
about 100× faster. Each generation can then become the teacher for the next.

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
| `value` | The points this player scored in that deal, master's doubling included, divided by 320. Lower is better: from −0.625 (master wins Jack's Ladder) to 2.0 (master takes every point of La Grande) |

The network is an MLP (default hidden layers 512-512-256) with two outputs:
- **Policy head:** trained with cross-entropy against the teacher's move preferences, counting legal moves only.
- **Value head:** a plain number, trained with mean squared error against the scaled points.

The Rust `NeuralBot` currently plays the policy head only. The value head is
there for the next step: guiding ISMCTS with the network.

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
learned well beats the heuristic bot clearly while playing about 100× faster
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
header  "LGD1", u32 version=2, u32 obs_size=490, u32 action_size=41, u32 encoding_version=2
record  f32[obs_size] obs, f32[action_size] policy, u8[action_size] mask, f32 value   (2169 bytes)
```

**`.lgw` (model):** see the comment at the top of `crates/core/src/nn.rs`.
`check_formats.py` verifies both formats against the Rust engine with only the
Python standard library: it writes a fixed network, and `lagrande-train
inspect-model` must print exactly the same numbers.

## Next steps (not built yet)

1. **Network-guided search:** use the policy head as move priors (PUCT) and the
   value head in place of heuristic rollouts. This removes the ceiling found in
   the ISMCTS benchmarks, where more search barely helped because the rollouts
   were weak.
2. **Expert iteration:** generate data with that stronger search, train the next
   generation, repeat.
3. **PyO3 bindings** for on-policy reinforcement learning (PPO) straight against
   the Rust engine from Python.
