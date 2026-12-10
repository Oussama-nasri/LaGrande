"""Train a policy/value network on self-play data and export it for the Rust engine.

Example:
    python train.py --data ../data/gen0-*.lgd.gz --out ../models/gen1.lgw --epochs 20

gen3 recipe (values blended with the teacher's estimates, sharper policy):
    python train.py --data '../data/*.lgd.gz' --out ../models/gen3.lgw --epochs 20         --value-mix 0.5 --value-weight 2 --policy-temp 0.5

Writes:
    ../models/gen1.lgw   weights for the Rust NeuralBot (`nn:../models/gen1.lgw`)
    ../models/gen1.pt    PyTorch checkpoint (use with --resume to continue training)
    ../models/gen1.onnx  only with --onnx
"""

from __future__ import annotations

import argparse
import glob
import math
import time
from pathlib import Path

import numpy as np
import torch
import torch.nn.functional as F

from lagrande_train.formats import POINT_SCALE, load_lgd
from lagrande_train.model import PolicyValueNet, export_lgw, export_onnx, load_checkpoint, save_checkpoint


def parse_args():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--data", nargs="+", required=True, help=".lgd or .lgd.gz files (globs allowed)")
    p.add_argument("--out", required=True, help="output .lgw path; .pt/.onnx go next to it")
    p.add_argument("--hidden", default="512,512,256", help="hidden layer sizes, comma-separated")
    p.add_argument("--epochs", type=int, default=20)
    p.add_argument("--batch", type=int, default=1024)
    p.add_argument("--lr", type=float, default=1e-3)
    p.add_argument("--weight-decay", type=float, default=1e-4)
    p.add_argument("--value-weight", type=float, default=1.0, help="weight of the value loss")
    p.add_argument("--value-mix", type=float, default=0.0,
                   help="value target = (1 - mix) * the deal's outcome + mix * the teacher's estimate "
                        "(format v3 data; v2 samples use the outcome for both)")
    p.add_argument("--policy-temp", type=float, default=1.0,
                   help="sharpen the teacher's visit shares: target ~ share ** (1 / temp); below 1 is sharper")
    p.add_argument("--val-fraction", type=float, default=0.05)
    p.add_argument("--resume", help="start from this .pt checkpoint (fine-tune on new data)")
    p.add_argument("--onnx", action="store_true", help="also export an ONNX model")
    p.add_argument("--device", default="auto", help="auto, cpu, cuda or mps")
    p.add_argument("--seed", type=int, default=0)
    return p.parse_args()


def pick_device(name: str) -> torch.device:
    if name != "auto":
        return torch.device(name)
    if torch.cuda.is_available():
        return torch.device("cuda")
    if getattr(torch.backends, "mps", None) and torch.backends.mps.is_available():
        return torch.device("mps")
    return torch.device("cpu")


def losses(model, obs, policy, mask, value):
    logits, value_pred = model(obs)
    logits = logits.masked_fill(~mask, -1e9)
    log_probs = F.log_softmax(logits, dim=-1)
    policy_loss = -(policy * log_probs).sum(-1).mean()
    value_loss = F.mse_loss(value_pred, value)
    agree = (logits.argmax(-1) == policy.argmax(-1)).float().mean()
    # Mean error of the predicted deal score, in game points.
    value_mae = (value_pred - value).abs().mean() * POINT_SCALE
    return policy_loss, value_loss, agree, value_mae


def batches(n: int, size: int, shuffle: bool, generator=None):
    order = torch.randperm(n, generator=generator) if shuffle else torch.arange(n)
    for start in range(0, n, size):
        yield order[start : start + size]


def main():
    args = parse_args()
    torch.manual_seed(args.seed)
    device = pick_device(args.device)
    paths = sorted({p for pattern in args.data for p in (glob.glob(pattern) or [pattern])})
    print(f"loading {len(paths)} file(s)")
    data = load_lgd(paths)
    n = len(data["value"])
    print(f"{n:,} samples, obs {data['obs_size']}, actions {data['action_size']}, "
          f"encoding v{data['encoding_version']}, device {device}")

    obs = torch.from_numpy(data["obs"])  # float16, cast per batch
    policy = torch.from_numpy(data["policy"])
    mask = torch.from_numpy(data["mask"])
    if not 0.0 <= args.value_mix <= 1.0:
        raise SystemExit("--value-mix must be between 0 and 1")
    if args.policy_temp <= 0:
        raise SystemExit("--policy-temp must be above 0")
    # One outcome is noisy (the hidden cards fell one way); the teacher's
    # estimate averages hundreds of guesses of them. Blend the two.
    value = torch.from_numpy((1 - args.value_mix) * data["value"] + args.value_mix * data["search_value"])
    print(f"value target: {1 - args.value_mix:.2f} x outcome + {args.value_mix:.2f} x search estimate; "
          f"policy temperature {args.policy_temp}")
    # Legal actions must carry all of the target's probability.
    # Checked in chunks: a float copy of every policy at once costs gigabytes.
    for at in range(0, n, 1 << 20):
        chunk = slice(at, at + (1 << 20))
        off = (policy[chunk].float() * (~mask[chunk])).sum(-1)
        assert bool((off < 1e-3).all()), "policy target on an illegal action"

    gen = torch.Generator().manual_seed(args.seed)
    perm = torch.randperm(n, generator=gen)
    n_val = max(1, int(n * args.val_fraction))
    val_idx, train_idx = perm[:n_val], perm[n_val:]

    if args.resume:
        model, _ = load_checkpoint(args.resume)
        print(f"resumed from {args.resume} (hidden {model.hidden})")
        if model.obs_size != data["obs_size"] or model.action_size != data["action_size"]:
            raise SystemExit("checkpoint shape does not match the data")
    else:
        hidden = [int(h) for h in args.hidden.split(",") if h.strip()]
        model = PolicyValueNet(data["obs_size"], data["action_size"], hidden)
    model.to(device)
    params = sum(p.numel() for p in model.parameters())
    print(f"model: hidden {model.hidden}, {params:,} parameters")

    opt = torch.optim.AdamW(model.parameters(), lr=args.lr, weight_decay=args.weight_decay)
    steps_per_epoch = math.ceil(len(train_idx) / args.batch)
    sched = torch.optim.lr_scheduler.OneCycleLR(
        opt, max_lr=args.lr, total_steps=max(1, steps_per_epoch * args.epochs), pct_start=0.1
    )

    def sharpen(p):
        # The search spreads visits to explore; a temperature below 1 brings
        # back its preference, so the policy can rank moves for a later search.
        if args.policy_temp == 1.0:
            return p
        p = p.clamp_min(0) ** (1.0 / args.policy_temp)
        return p / p.sum(-1, keepdim=True).clamp_min(1e-12)

    def to_device(idx):
        return (
            obs[idx].to(device, non_blocking=True).float(),
            sharpen(policy[idx].to(device, non_blocking=True).float()),
            mask[idx].to(device, non_blocking=True),
            value[idx].to(device, non_blocking=True),
        )

    @torch.no_grad()
    def evaluate():
        model.eval()
        totals = np.zeros(4)
        count = 0
        for b in batches(len(val_idx), 8192, shuffle=False):
            idx = val_idx[b]
            out = losses(model, *to_device(idx))
            totals += np.array([float(x) for x in out]) * len(idx)
            count += len(idx)
        model.train()
        return totals / count

    out = Path(args.out)
    best = math.inf
    print(f"epoch  train_loss  val_policy  val_value  agree%  value_err(pts)  time")
    for epoch in range(1, args.epochs + 1):
        t0 = time.time()
        running, seen = 0.0, 0
        for b in batches(len(train_idx), args.batch, shuffle=True, generator=gen):
            idx = train_idx[b]
            pl, vl, _, _ = losses(model, *to_device(idx))
            loss = pl + args.value_weight * vl
            opt.zero_grad(set_to_none=True)
            loss.backward()
            opt.step()
            sched.step()
            running += float(loss.detach()) * len(idx)
            seen += len(idx)
        vp, vv, agree, vmae = evaluate()
        val_loss = vp + args.value_weight * vv
        print(f"{epoch:5d}  {running / seen:10.4f}  {vp:10.4f}  {vv:9.4f}  {100 * agree:6.1f}  "
              f"{vmae:14.1f}  {time.time() - t0:5.0f}s")
        if val_loss < best:
            best = val_loss
            save_checkpoint(model, out.with_suffix(".pt"), {"epoch": epoch, "val_loss": val_loss,
                                                            "encoding_version": data["encoding_version"]})
            export_lgw(model, out, data["encoding_version"])

    print(f"best validation loss {best:.4f}; wrote {out} and {out.with_suffix('.pt')}")
    if args.onnx:
        best_model, _ = load_checkpoint(out.with_suffix(".pt"))
        try:
            export_onnx(best_model, out.with_suffix(".onnx"))
            print(f"wrote {out.with_suffix('.onnx')}")
        except Exception as e:  # the .lgw and .pt are already saved; ONNX is optional
            print(f"ONNX export failed ({type(e).__name__}: {e}); the .lgw and .pt files are fine.")
            print("Install the exporter's packages with: pip install onnx onnxscript")


if __name__ == "__main__":
    main()
