"""Sophontic's 124M Geometric Reasoner, as an optional True/False demo.

ONLY DATA IS DOWNLOADED, NEVER CODE. The two files are the published weights and the GPT-2
tokenizer, each pinned to an exact SHA-256. The model runs on the GPT-2 classes in
`transformers`, which forge already installs, so none of Sophontic's code is copied or run.

IT IS NOT A BASEMODEL. It reads one answer token after four latent steps, so it cannot chat,
call tools, or be bound to an Agent, and it is not in config/base-models.yaml. Outside
True/False puzzles it answers "False" to everything, which is why `ask` refuses other input.

LICENCE. The weights are BSD-3-Clause with all patent rights reserved by Sophontic Inc. See
THIRD_PARTY_NOTICES.md. Nothing is fetched until the operator accepts those terms.
"""

from __future__ import annotations

import hashlib
import os
import re
import threading
import urllib.request
from dataclasses import dataclass
from pathlib import Path
from typing import Any


@dataclass(frozen=True)
class RemoteFile:
    name: str
    url: str
    sha256: str
    size: int


WEIGHTS = RemoteFile(
    name="sophontic-reasoner-phase4b-step1000.safetensors",
    url=(
        "https://github.com/SophonticAI/Geometric-Reasoner-124M/releases/download/v1.0.0/"
        "sophontic-reasoner-phase4b-step1000.safetensors"
    ),
    sha256="07ec2e4489b3bfdfaf5aa19e5b39221908ae73eae186ea2b7148fb35c78ce843",
    size=652_181_176,
)
TOKENIZER = RemoteFile(
    name="gpt2-tokenizer.json",
    url=(
        "https://huggingface.co/openai-community/gpt2/resolve/"
        "607a30d783dfa663caf39e06633721c8d4cfcd7e/tokenizer.json"
    ),
    sha256="8414cab924d8b9b33013f0d221c5862f365ee9be39c5c2bfae8a5a9e970478a6",
    size=1_355_256,
)
FILES = (TOKENIZER, WEIGHTS)
TOTAL_BYTES = sum(item.size for item in FILES)

LATENT_STEPS = 4
MAX_POSITIONS = 1024
_START_LATENT, _LATENT, _END_LATENT = 50257, 50258, 50259
_ANSWER_PREFIX = (21017, 220)  # "###" and a single space
_PUZZLE = re.compile(r"\btrue or false\s*:\s*\S", re.IGNORECASE)
_CHUNK = 1024 * 1024
_TIMEOUT_SECONDS = 60


class DownloadError(Exception):
    """A file could not be fetched, or is not the file that was pinned."""


class NotReady(Exception):
    """The demo has not been downloaded."""


class Busy(Exception):
    """A download is already running."""


class NotAPuzzle(ValueError):
    """The question is not one this model can answer."""


def demos_root() -> Path:
    return Path(os.environ.get("ARMADA_DEMOS_ROOT", "/data/demos")) / "geometric-reasoner"


def fetch(item: RemoteFile, target: Path, on_bytes: Any) -> None:
    """Download to a temporary name and rename only after the hash matches.

    A file under its final name is therefore always complete and verified, which is what
    lets `status` trust the file's presence after a restart.
    """
    partial = target.with_suffix(target.suffix + ".part")
    digest = hashlib.sha256()
    try:
        with urllib.request.urlopen(item.url, timeout=_TIMEOUT_SECONDS) as response, partial.open("wb") as out:
            while chunk := response.read(_CHUNK):
                digest.update(chunk)
                out.write(chunk)
                on_bytes(len(chunk))
        if digest.hexdigest() != item.sha256:
            raise DownloadError(f"{item.name} does not match its expected checksum, so it was discarded")
        partial.replace(target)
    except OSError as exc:
        raise DownloadError(f"{item.name} could not be downloaded: {exc}") from exc
    finally:
        partial.unlink(missing_ok=True)


class ReasonerModel:
    """The published weights on the stock GPT-2 classes, plus the four latent steps."""

    def __init__(self, folder: Path) -> None:
        import torch  # type: ignore[import-not-found]
        from safetensors.torch import load_file
        from tokenizers import Tokenizer
        from transformers import GPT2Config, GPT2LMHeadModel  # type: ignore[import-not-found]

        weights = load_file(str(folder / WEIGHTS.name))
        self._tokenizer = Tokenizer.from_file(str(folder / TOKENIZER.name))
        self._tokens = weights.pop("token_embedding.weight")
        self._positions = weights.pop("position_embedding.weight")

        renamed: dict[str, Any] = {
            "transformer.wte.weight": self._tokens,
            # Zeroed because a latent slot is replaced whole, position included. Positions
            # are added in `answer`, so GPT-2 must not add them a second time.
            "transformer.wpe.weight": torch.zeros_like(self._positions),
        }
        for name, tensor in weights.items():
            if name == "lm_head.weight":
                renamed[name] = tensor
                continue
            # GPT-2's attention and MLP layers store weights transposed.
            if re.search(r"\.(c_attn|c_proj|c_fc)\.weight$", name):
                tensor = tensor.t().contiguous()
            renamed["transformer." + re.sub(r"^blocks\.", "h.", name)] = tensor

        model = GPT2LMHeadModel(
            GPT2Config(
                vocab_size=self._tokens.shape[0],
                n_positions=self._positions.shape[0],
                tie_word_embeddings=False,
            )
        )
        model.load_state_dict(renamed, strict=True)
        self._model = model.eval()

    def answer(self, question: str) -> str:
        import torch  # type: ignore[import-not-found]

        ids = self._tokenizer.encode(question + "\n").ids
        first_latent = len(ids) + 1
        ids = [*ids, _START_LATENT, *([_LATENT] * LATENT_STEPS), _END_LATENT, *_ANSWER_PREFIX]
        if len(ids) > MAX_POSITIONS:
            raise NotAPuzzle(
                f"the puzzle is {len(ids)} tokens with its markers; this model reads at most {MAX_POSITIONS}"
            )

        with torch.inference_mode():
            inputs = (self._tokens[ids] + self._positions[: len(ids)]).unsqueeze(0)
            for slot in range(first_latent, first_latent + LATENT_STEPS):
                hidden = self._model.transformer(inputs_embeds=inputs, use_cache=False).last_hidden_state
                inputs[0, slot] = hidden[0, slot - 1]
            hidden = self._model.transformer(inputs_embeds=inputs, use_cache=False).last_hidden_state
            token = int(self._model.lm_head(hidden[0, -1]).argmax())
        return self._tokenizer.decode([token]).strip()


class Reasoner:
    """Download state and the loaded model. One per process."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._model_lock = threading.Lock()
        self._model: ReasonerModel | None = None
        self._downloading = False
        self._received = 0
        self._error: str | None = None

    def _present(self) -> bool:
        root = demos_root()
        return all(
            (root / item.name).is_file() and (root / item.name).stat().st_size == item.size
            for item in FILES
        )

    def status(self) -> dict[str, Any]:
        with self._lock:
            if self._downloading:
                state = "downloading"
            elif self._present():
                state = "ready"
            else:
                state = "failed" if self._error else "not_downloaded"
            return {
                "state": state,
                "received_bytes": self._received if state == "downloading" else 0,
                "total_bytes": TOTAL_BYTES,
                "error": self._error if state == "failed" else None,
            }

    def start_download(self) -> None:
        with self._lock:
            if self._downloading:
                raise Busy("the download is already running")
            if self._present():
                return
            self._downloading, self._received, self._error = True, 0, None
        threading.Thread(target=self._download, name="reasoner-download", daemon=True).start()

    def _count(self, size: int) -> None:
        with self._lock:
            self._received += size

    def _download(self) -> None:
        error: str | None = None
        try:
            root = demos_root()
            root.mkdir(parents=True, exist_ok=True)
            for item in FILES:
                fetch(item, root / item.name, self._count)
        except (DownloadError, OSError) as exc:
            error = str(exc)
        finally:
            with self._lock:
                self._downloading, self._error = False, error

    def remove(self) -> None:
        """Delete the files and free the memory the model was using."""
        with self._model_lock, self._lock:
            if self._downloading:
                raise Busy("the download is still running")
            self._model, self._error = None, None
            for item in FILES:
                (demos_root() / item.name).unlink(missing_ok=True)

    def ask(self, question: str) -> str:
        question = question.strip()
        if not _PUZZLE.search(question):
            raise NotAPuzzle(
                "End the puzzle with “True or false:” and a statement. This model answers "
                "“False” to anything else, so other questions are refused."
            )
        with self._model_lock:
            if self._model is None:
                if not self._present():
                    raise NotReady("the Geometric Reasoner has not been downloaded")
                self._model = ReasonerModel(demos_root())
            return self._model.answer(question)


reasoner = Reasoner()
