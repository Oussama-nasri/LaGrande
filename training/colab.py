"""Builds training/colab.ipynb from the cells below. Run: python colab.py"""

import json
from pathlib import Path

CELLS = [
    ("markdown", """# La Grande: train a neural bot

1. Copy the project folder (without `target/`) to Google Drive as `MyDrive/LaGrande`.
2. Put your `.lgd.gz` data files in `MyDrive/LaGrande/data/`, or generate them below.
3. **Runtime → Change runtime type → GPU** (T4 is fine), then run the cells in order.

The trained model lands in `MyDrive/LaGrande/models/`. Download the `.lgw` file and play it
locally with `nn:models/NAME.lgw`."""),
    ("code", """from google.colab import drive
drive.mount('/content/drive')
PROJECT = '/content/drive/MyDrive/LaGrande'
NAME = 'gen3'  # the generation to train: the model is saved as models/NAME.lgw
%cd {PROJECT}
!ls data models 2>/dev/null; nvidia-smi --query-gpu=name --format=csv,noheader || echo 'no GPU: training will be slow'"""),
    ("code", """# PyTorch and numpy are preinstalled on Colab; this adds onnx for --onnx.
!pip install -q -r training/requirements.txt"""),
    ("markdown", """## Optional: generate data here

Colab CPUs are slow (2 cores), so generating on your own PC is usually faster.
This builds the Rust generator once (about 2 minutes), then plays self-play matches."""),
    ("code", """GENERATE = False  # set to True to generate data in Colab
if GENERATE:
    !curl -sSf https://sh.rustup.rs | sh -s -- -y --profile minimal > /dev/null
    !~/.cargo/bin/cargo build --release -p lagrande-train -q --target-dir /content/target
    !/content/target/release/lagrande-train generate --matches 200 --teacher ismcts:1000 --seed 101 --out data/colab-101.lgd.gz"""),
    ("markdown", """## Train

About 620 samples per match. 1,000 matches (about 620k samples) trains in a few minutes on a T4.
Watch `agree%` (how often the network picks the same card as the search teacher) and
`value_err`, the mean error of its predicted deal score in points.

The gen3 recipe:
- **`--value-mix 0.5`**: the value target is half the deal's outcome, half the teacher's own
  estimate over hundreds of guessed deals. The outcome alone is noisy, which left gen2's value
  head blind to risk.
- **`--value-weight 2`**: the value matters as much as the policy once the network guides a search.
- **`--policy-temp 0.5`**: sharpens the teacher's visit shares, so the policy ranks moves
  clearly instead of spreading its weight.

gen2's data (format v2) still loads; its samples use the outcome for both targets."""),
    ("code", """!cd training && python train.py --data '../data/*.lgd.gz' --out ../models/{NAME}.lgw --epochs 20 --value-mix 0.5 --value-weight 2 --policy-temp 0.5 --onnx"""),
    ("markdown", """## Continue training on new data

Fine-tune the previous generation instead of starting from scratch:"""),
    ("code", """# !cd training && python train.py --data '../data/*.lgd.gz' --resume ../models/gen3.pt --out ../models/gen4.lgw --epochs 10 --lr 3e-4 --value-mix 0.5 --value-weight 2 --policy-temp 0.5"""),
    ("markdown", """## Optional: benchmark here

Builds the simulator and pits the network against the heuristic and ISMCTS bots."""),
    ("code", """BENCHMARK = False
if BENCHMARK:
    !curl -sSf https://sh.rustup.rs | sh -s -- -y --profile minimal > /dev/null
    !~/.cargo/bin/cargo build --release -p lagrande-sim -q --target-dir /content/target
    !/content/target/release/lagrande-sim --matches 400 --bots nn:models/{NAME}.lgw,heuristic,heuristic,heuristic
    # The real test for gen3: does guiding the search with it beat plain ISMCTS?
    !/content/target/release/lagrande-sim --matches 100 --bots guided:100:models/{NAME}.lgw,ismcts,ismcts,ismcts"""),
]


def main():
    nb = {
        "nbformat": 4,
        "nbformat_minor": 5,
        "metadata": {
            "accelerator": "GPU",
            "colab": {"provenance": []},
            "kernelspec": {"display_name": "Python 3", "name": "python3"},
            "language_info": {"name": "python"},
        },
        "cells": [],
    }
    for i, (kind, source) in enumerate(CELLS):
        cell = {"cell_type": kind, "id": f"cell-{i}", "metadata": {}, "source": source.splitlines(keepends=True)}
        if kind == "code":
            cell["outputs"] = []
            cell["execution_count"] = None
        nb["cells"].append(cell)
    out = Path(__file__).with_name("colab.ipynb")
    out.write_text(json.dumps(nb, indent=1) + "\n", encoding="utf-8")
    print(f"wrote {out}")


if __name__ == "__main__":
    main()
