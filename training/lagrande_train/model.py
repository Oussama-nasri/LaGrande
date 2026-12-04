"""The policy/value network, mirrored exactly by ``crates/core/src/nn.rs``."""

from __future__ import annotations

import inspect
from pathlib import Path

import torch
import torch.nn as nn

from .formats import write_lgw


class PolicyValueNet(nn.Module):
    """MLP trunk with ReLU, a policy head (logits) and a linear value head.

    The value is the predicted points this player scores in the current deal
    (the master's doubling included) divided by POINT_SCALE (320). Lower is
    better; it ranges from about -0.625 (winning Jack's Ladder as master) to
    2.0 (every point of La Grande as master).
    Only ``nn.Linear`` + ``ReLU`` are used so the Rust side can run it without
    any ML library. Changing the architecture means changing ``nn.rs`` too.
    """

    def __init__(self, obs_size: int, action_size: int, hidden=(512, 512, 256)):
        super().__init__()
        self.obs_size = obs_size
        self.action_size = action_size
        self.hidden = list(hidden)
        layers: list[nn.Module] = []
        dim = obs_size
        for h in self.hidden:
            layers += [nn.Linear(dim, h), nn.ReLU()]
            dim = h
        self.trunk = nn.Sequential(*layers)
        self.policy = nn.Linear(dim, action_size)
        self.value = nn.Linear(dim, 1)

    def forward(self, obs: torch.Tensor):
        h = self.trunk(obs)
        return self.policy(h), self.value(h).squeeze(-1)

    def linear_layers(self) -> list[nn.Linear]:
        return [m for m in self.trunk if isinstance(m, nn.Linear)] + [self.policy, self.value]

    def config(self) -> dict:
        return {"obs_size": self.obs_size, "action_size": self.action_size, "hidden": self.hidden}


def export_lgw(model: PolicyValueNet, path: str | Path, encoding_version: int) -> None:
    layers = [
        (layer.weight.detach().cpu().float().numpy(), layer.bias.detach().cpu().float().numpy())
        for layer in model.linear_layers()
    ]
    write_lgw(path, layers, model.obs_size, model.action_size, encoding_version)


def export_onnx(model: PolicyValueNet, path: str | Path) -> None:
    """ONNX copy for ONNX Runtime (server ``ort`` crate or ``onnxruntime-web``)."""
    model = model.cpu().eval()
    kwargs = {}
    if "dynamo" in inspect.signature(torch.onnx.export).parameters:
        # torch >= 2.9 defaults to the dynamo exporter, which needs onnxscript.
        # The classic exporter handles this plain MLP and only needs onnx.
        kwargs["dynamo"] = False
    torch.onnx.export(
        model,
        torch.zeros(1, model.obs_size),
        str(path),
        input_names=["obs"],
        output_names=["policy_logits", "value"],
        dynamic_axes={"obs": {0: "batch"}, "policy_logits": {0: "batch"}, "value": {0: "batch"}},
        **kwargs,
    )


def save_checkpoint(model: PolicyValueNet, path: str | Path, extra: dict | None = None) -> None:
    Path(path).parent.mkdir(parents=True, exist_ok=True)
    torch.save({"config": model.config(), "state_dict": model.state_dict(), **(extra or {})}, path)


def load_checkpoint(path: str | Path, map_location="cpu") -> tuple[PolicyValueNet, dict]:
    ckpt = torch.load(path, map_location=map_location, weights_only=False)
    cfg = ckpt["config"]
    model = PolicyValueNet(cfg["obs_size"], cfg["action_size"], cfg["hidden"])
    model.load_state_dict(ckpt["state_dict"])
    return model, ckpt
