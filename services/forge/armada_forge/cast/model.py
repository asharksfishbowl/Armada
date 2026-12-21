"""Train and harden a board-scale character model.

The network is a context window of embeddings, one ReLU hidden layer, and a vocab head.
That is small enough for the carrier flash and still a trained model whose weights become
the ROM image.
"""

from __future__ import annotations

import math
import random
from typing import Any

CONTEXT = 8
EMBED = 8
HIDDEN = 24
MAX_VOCAB = 48
MAX_TEXT = 20_000
MAX_STEPS = 1600


def train_and_harden(text: str, steps: int = 1200, seed: int = 7) -> dict[str, Any]:
    text = text.strip()
    if len(text) < 40:
        raise ValueError("Need at least a short paragraph of domain text to cast a model.")
    if len(text) > MAX_TEXT:
        text = text[:MAX_TEXT]
    steps = max(40, min(int(steps), MAX_STEPS))
    vocab = _vocab(text)
    tokens = [_index(vocab, ch) for ch in text]
    if len(tokens) <= CONTEXT + 1:
        raise ValueError("Domain text is too short after tokenization.")

    rng = random.Random(seed)
    weights = _init(len(vocab), rng)
    loss = 0.0
    for step in range(steps):
        start = rng.randrange(0, len(tokens) - CONTEXT - 1)
        window = tokens[start : start + CONTEXT]
        target = tokens[start + CONTEXT]
        step_loss, grads = _backward(weights, window, target)
        loss = step_loss if step == 0 else 0.98 * loss + 0.02 * step_loss
        _apply(weights, grads, 0.1)

    hardened = {name: _quantize(matrix) for name, matrix in weights.items() if name != "vocab"}
    sample = _sample(hardened, vocab, text[:12], 80)
    rom_bits = sum(len(matrix["q"]) * 4 for matrix in hardened.values())
    return {
        "name": f"cast-{seed:04x}",
        "vocab": vocab,
        "steps": steps,
        "seed": seed,
        "final_loss": loss,
        "parameter_count": sum(len(matrix["q"]) for matrix in hardened.values()),
        "rom_bits": rom_bits,
        "hardened_sample": sample,
        "architecture": {
            "context": CONTEXT,
            "embed": EMBED,
            "hidden": HIDDEN,
            "vocab": len(vocab),
        },
        "weights": hardened,
    }


def _vocab(text: str) -> list[str]:
    counts: dict[str, int] = {}
    for ch in text:
        if ch != "\n" and ch != " " and not ch.isprintable():
            continue
        counts[ch] = counts.get(ch, 0) + 1
    ranked = sorted(counts, key=lambda ch: (-counts[ch], ch))
    return ranked[:MAX_VOCAB]


def _index(vocab: list[str], ch: str) -> int:
    try:
        return vocab.index(ch)
    except ValueError:
        return 0


def _init(vocab: int, rng: random.Random) -> dict[str, list[float]]:
    def fill(n: int, scale: float) -> list[float]:
        return [rng.gauss(0.0, scale) for _ in range(n)]

    return {
        "embed": fill(vocab * EMBED, 0.08),
        "hidden": fill(HIDDEN * CONTEXT * EMBED, 0.12),
        "hidden_bias": [0.0] * HIDDEN,
        "head": fill(vocab * HIDDEN, 0.12),
        "head_bias": [0.0] * vocab,
    }


def _forward(weights: dict[str, list[float]], window: list[int]) -> tuple[list[float], list[float], list[float]]:
    embedded: list[float] = []
    for token in window:
        base = token * EMBED
        embedded.extend(weights["embed"][base : base + EMBED])
    hidden_pre: list[float] = []
    hidden: list[float] = []
    width = CONTEXT * EMBED
    for h in range(HIDDEN):
        acc = weights["hidden_bias"][h]
        row = h * width
        for i in range(width):
            acc += weights["hidden"][row + i] * embedded[i]
        hidden_pre.append(acc)
        hidden.append(acc if acc > 0 else 0.0)
    logits: list[float] = []
    vocab = len(weights["head_bias"])
    for v in range(vocab):
        acc = weights["head_bias"][v]
        row = v * HIDDEN
        for h in range(HIDDEN):
            acc += weights["head"][row + h] * hidden[h]
        logits.append(acc)
    return embedded, hidden, logits


def _backward(
    weights: dict[str, list[float]], window: list[int], target: int
) -> tuple[float, dict[str, list[float]]]:
    embedded, hidden, logits = _forward(weights, window)
    peak = max(logits)
    exps = [math.exp(value - peak) for value in logits]
    total = sum(exps)
    probs = [value / total for value in exps]
    loss = -math.log(max(probs[target], 1e-8))
    dlogits = probs[:]
    dlogits[target] -= 1.0

    grads = {name: [0.0] * len(values) for name, values in weights.items()}
    dhidden = [0.0] * HIDDEN
    for v, dl in enumerate(dlogits):
        grads["head_bias"][v] += dl
        row = v * HIDDEN
        for h in range(HIDDEN):
            grads["head"][row + h] += dl * hidden[h]
            dhidden[h] += dl * weights["head"][row + h]
    width = CONTEXT * EMBED
    dembed = [0.0] * width
    for h in range(HIDDEN):
        if hidden[h] <= 0:
            continue
        grads["hidden_bias"][h] += dhidden[h]
        row = h * width
        for i in range(width):
            grads["hidden"][row + i] += dhidden[h] * embedded[i]
            dembed[i] += dhidden[h] * weights["hidden"][row + i]
    for pos, token in enumerate(window):
        base = token * EMBED
        for d in range(EMBED):
            grads["embed"][base + d] += dembed[pos * EMBED + d]
    return loss, grads


def _apply(weights: dict[str, list[float]], grads: dict[str, list[float]], lr: float) -> None:
    for name, values in weights.items():
        grad = grads[name]
        for i, value in enumerate(values):
            values[i] = value - lr * grad[i]


def _quantize(values: list[float]) -> dict[str, Any]:
    peak = max((abs(value) for value in values), default=0.0)
    scale = 1.0 if peak < 1e-8 else peak / 7.0
    quantized = [max(-7, min(7, int(round(value / scale)))) for value in values]
    return {"q": quantized, "scale": scale}


def _dequant(matrix: dict[str, Any]) -> list[float]:
    scale = float(matrix["scale"])
    return [int(value) * scale for value in matrix["q"]]


def _sample(hardened: dict[str, dict[str, Any]], vocab: list[str], prompt: str, count: int) -> str:
    weights = {name: _dequant(matrix) for name, matrix in hardened.items()}
    tokens = [_index(vocab, ch) for ch in prompt] or [0]
    out = prompt
    for _ in range(count):
        window = tokens[-CONTEXT:]
        if len(window) < CONTEXT:
            window = [0] * (CONTEXT - len(window)) + window
        _embedded, _hidden, logits = _forward(weights, window)
        nxt = max(range(len(logits)), key=lambda i: logits[i])
        tokens.append(nxt)
        out += vocab[nxt]
    return out
