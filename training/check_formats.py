"""Checks the Rust <-> Python file formats using only the standard library.

    python check_formats.py DATA.lgd[.gz] OUT.lgw

1. Reads the data header and the first samples, and checks they make sense.
2. Writes a small network with fixed weights to OUT.lgw and prints its output
   on the probe input. Run `lagrande-train inspect-model OUT.lgw`: the numbers
   must match, which proves Python and Rust agree on the model format and the
   forward pass.
"""

from __future__ import annotations

import math
import struct
import sys

from lagrande_train.formats import (
    forward_python,
    open_maybe_gzip,
    probe_input,
    read_data_header,
    record_size,
    write_lgw,
)


def check_data(path: str, samples: int = 3000) -> tuple[int, int, int]:
    with open_maybe_gzip(path) as f:
        obs, actions, encoding, version = read_data_header(f)
        size = record_size(obs, actions, version)
        print(f"{path}: format v{version}, obs {obs}, actions {actions}, encoding v{encoding}, {size} bytes/sample")
        checked = 0
        for i in range(samples):
            raw = f.read(size)
            if not raw:
                break
            checked += 1
            if len(raw) != size:
                raise SystemExit(f"sample {i} is truncated")
            features = struct.unpack_from(f"<{obs}f", raw, 0)
            policy = struct.unpack_from(f"<{actions}f", raw, 4 * obs)
            mask = raw[4 * obs + 4 * actions : 4 * obs + 5 * actions]
            (value,) = struct.unpack_from("<f", raw, 4 * obs + 5 * actions)
            search = struct.unpack_from("<f", raw, 4 * obs + 5 * actions + 4)[0] if version >= 3 else value
            assert all(math.isfinite(x) for x in features), "non-finite feature"
            assert abs(sum(policy) - 1.0) < 1e-4, f"policy sums to {sum(policy)}"
            assert all(p == 0 or m == 1 for p, m in zip(policy, mask)), "target on an illegal action"
            assert sum(mask) >= 2, "only real decisions are recorded"
            # Scaled deal points: -640 (the master sweeps La Grande) .. 640 (the
            # master takes every point of La Grande without sweeping).
            for v in (value, search):
                assert -640 / 320 - 1e-6 <= v <= 640 / 320 + 1e-6, f"value {v}"
            assert sum(features[:32]) >= 1, "the player holds cards"
        print(f"  first {checked} samples look valid")
    return obs, actions, encoding


def fixed_network(obs: int, actions: int, hidden=(8, 4)):
    layers = []
    dims = [obs, *hidden]
    for k in range(len(hidden)):
        layers.append(
            (
                [[math.sin(r * 31 + c * 17 + k) * 0.1 for c in range(dims[k])] for r in range(dims[k + 1])],
                # Positive biases keep most ReLUs active, so every weight matters.
                [0.3 + math.cos(r + k) * 0.1 for r in range(dims[k + 1])],
            )
        )
    last = dims[-1]
    layers.append(([[math.sin(r * 7 + c * 3) * 0.3 for c in range(last)] for r in range(actions)],
                   [0.01 * r for r in range(actions)]))
    layers.append(([[math.cos(c) * 0.5 for c in range(last)]], [0.05]))
    return layers


def main():
    if len(sys.argv) != 3:
        raise SystemExit(__doc__)
    obs, actions, encoding = check_data(sys.argv[1])
    layers = fixed_network(obs, actions)
    write_lgw(sys.argv[2], layers, obs, actions, encoding)
    logits, value = forward_python(layers, probe_input(obs))
    # Round through float32 like the file does, so the comparison is fair.
    logits = [struct.unpack("<f", struct.pack("<f", x))[0] for x in logits]
    print(f"wrote {sys.argv[2]}")
    print("probe: logits[0..5] = [" + ", ".join(f"{x:.6f}" for x in logits[:5]) + f"], value = {value:.6f}")


if __name__ == "__main__":
    main()
