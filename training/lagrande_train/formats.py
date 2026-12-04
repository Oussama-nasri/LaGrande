"""Readers and writers for the files shared with the Rust engine.

* ``.lgd`` / ``.lgd.gz``: training samples written by ``lagrande-train generate``.
* ``.lgw``: network weights read by the Rust ``NeuralBot`` (``crates/core/src/nn.rs``).

The writer and the header checks use only the standard library, so the format
can be checked without numpy or torch (see ``check_formats.py``).
"""

from __future__ import annotations

import gzip
import struct
from pathlib import Path
from typing import Iterable, Sequence

DATA_MAGIC = b"LGD1"
DATA_VERSION = 2
MODEL_MAGIC = b"LGW1"
MODEL_VERSION = 2

# Points are divided by this in value targets and outputs (encode::POINT_SCALE).
POINT_SCALE = 320.0

# magic, format version, obs size, action size, encoding version
HEADER = struct.Struct("<4sIIII")


def open_maybe_gzip(path: str | Path):
    return gzip.open(path, "rb") if str(path).endswith(".gz") else open(path, "rb")


def read_data_header(f) -> tuple[int, int, int]:
    """Returns (obs_size, action_size, encoding_version)."""
    raw = f.read(HEADER.size)
    if len(raw) != HEADER.size:
        raise ValueError("file too short for an .lgd header")
    magic, version, obs, actions, encoding = HEADER.unpack(raw)
    if magic != DATA_MAGIC:
        raise ValueError("not an .lgd file")
    if version != DATA_VERSION:
        raise ValueError(f"data format version {version}, expected {DATA_VERSION}")
    return obs, actions, encoding


def record_size(obs: int, actions: int) -> int:
    # obs f32, policy f32, mask u8, value f32
    return 4 * obs + 4 * actions + actions + 4


def record_dtype(obs: int, actions: int):
    import numpy as np

    return np.dtype(
        [
            ("obs", "<f4", (obs,)),
            ("policy", "<f4", (actions,)),
            ("mask", "u1", (actions,)),
            ("value", "<f4"),
        ]
    )


def load_lgd(paths: Iterable[str | Path]) -> dict:
    """Loads samples from one or more files into numpy arrays.

    ``obs`` and ``policy`` are stored as float16 to halve memory (the features
    are 0/1 or small fractions, so nothing important is lost); cast batches to
    float32 before use.
    """
    import numpy as np

    parts = {"obs": [], "policy": [], "mask": [], "value": []}
    shape = None
    for path in paths:
        with open_maybe_gzip(path) as f:
            header = read_data_header(f)
            if shape is None:
                shape = header
            elif header != shape:
                raise ValueError(f"{path}: header {header} differs from {shape}")
            raw = f.read()
        obs, actions, _ = header
        size = record_size(obs, actions)
        if len(raw) % size:
            raise ValueError(f"{path}: truncated (size not a multiple of {size} bytes)")
        records = np.frombuffer(raw, dtype=record_dtype(obs, actions))
        parts["obs"].append(records["obs"].astype(np.float16))
        parts["policy"].append(records["policy"].astype(np.float16))
        parts["mask"].append(records["mask"].astype(bool))
        parts["value"].append(records["value"].astype(np.float32))
        del raw, records
        print(f"  {path}: {len(parts['value'][-1]):,} samples")
    if shape is None:
        raise ValueError("no data files given")
    data = {k: np.concatenate(v) for k, v in parts.items()}
    data["obs_size"], data["action_size"], data["encoding_version"] = shape
    return data


def _floats(values) -> bytes:
    """Little-endian float32 bytes from a numpy array or nested Python lists."""
    if hasattr(values, "astype"):
        return values.astype("<f4").tobytes()
    flat = []

    def walk(v):
        if isinstance(v, (list, tuple)):
            for x in v:
                walk(x)
        else:
            flat.append(float(v))

    walk(values)
    return struct.pack(f"<{len(flat)}f", *flat)


def write_lgw(
    path: str | Path,
    layers: Sequence[tuple[object, object]],
    obs_size: int,
    action_size: int,
    encoding_version: int,
) -> None:
    """Writes ``layers`` = trunk layers..., policy head, value head.

    Each layer is ``(weight, bias)`` with weight shaped ``[out][in]`` (the
    PyTorch ``nn.Linear.weight`` layout), as a numpy array or nested lists.
    """
    if len(layers) < 2:
        raise ValueError("need at least a policy and a value layer")
    out = bytearray()
    out += MODEL_MAGIC
    out += struct.pack("<5I", MODEL_VERSION, obs_size, action_size, encoding_version, len(layers) - 2)
    for weight, bias in layers:
        rows = len(weight)
        cols = len(weight[0])
        if len(bias) != rows:
            raise ValueError("bias length must equal the number of output rows")
        out += struct.pack("<2I", cols, rows)
        out += _floats(weight)
        out += _floats(bias)
    Path(path).parent.mkdir(parents=True, exist_ok=True)
    Path(path).write_bytes(bytes(out))


def probe_input(obs_size: int) -> list[float]:
    """The fixed input ``lagrande-train inspect-model`` evaluates."""
    return [((i % 7) - 3.0) / 10.0 for i in range(obs_size)]


def forward_python(layers, x: list[float]) -> tuple[list[float], float]:
    """Pure-Python forward pass, for checking the Rust implementation."""
    for weight, bias in layers[:-2]:
        x = [max(0.0, sum(w * v for w, v in zip(row, x)) + b) for row, b in zip(weight, bias)]
    pw, pb = layers[-2]
    vw, vb = layers[-1]
    logits = [sum(w * v for w, v in zip(row, x)) + b for row, b in zip(pw, pb)]
    value = sum(w * v for w, v in zip(vw[0], x)) + vb[0]
    return logits, value
