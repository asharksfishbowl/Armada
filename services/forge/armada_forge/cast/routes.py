"""Cast a board-scale model from a Corpus or an Adapter's Corpus, and download the package.

THE BASE MODEL IS NOT THE SILICON IMAGE. A shortlist BaseModel, and the LoRA Adapter
trained on it, are far larger than the carrier flash. Casting trains a compact character
model from the Corpus text, hardens those weights to int4, and packages the chosen board
for PCBWay. PCBWay fabricates that board. It does not fabricate an ASIC. The USB carrier
is the default. A PCIe card is a separate board: the iCE40 on the USB carrier has no PCIe
link, and the PCIe package does not include a PCIe endpoint bitstream.
"""

from __future__ import annotations

import json
import os
import uuid
from pathlib import Path
from typing import Any

from fastapi import APIRouter, HTTPException
from fastapi.responses import Response
from pydantic import BaseModel, Field

from armada_forge import db
from armada_forge.cast.boards import (
    DEFAULT_BOARD,
    board_spec,
    bom_lines,
    cost_defaults,
    known_board,
    limitation,
    list_boards,
    performance_parts,
    schematic,
)
from armada_forge.cast.model import train_and_harden
from armada_forge.cast.package import build_zip

router = APIRouter()


def casts_root() -> Path:
    return Path(os.environ.get("ARMADA_CASTS_ROOT", "/data/casts"))


class CastRequest(BaseModel):
    corpus_name: str | None = None
    adapter_id: str | None = None
    text: str | None = None
    steps: int = Field(default=1200, ge=40, le=1600)
    board_type: str = DEFAULT_BOARD


def _root() -> Path:
    root = casts_root()
    root.mkdir(parents=True, exist_ok=True)
    return root


def _record_path(cast_id: str) -> Path:
    return _root() / cast_id / "cast.json"


def _zip_path(cast_id: str) -> Path:
    return _root() / cast_id / "package.zip"


def _board_type(record: dict[str, Any]) -> str:
    value = str(record.get("board_type") or DEFAULT_BOARD)
    return value if known_board(value) else DEFAULT_BOARD


def _public(record: dict[str, Any]) -> dict[str, Any]:
    model = dict(record["model"])
    model.pop("weights", None)
    board_type = _board_type(record)
    return {
        "cast_id": record["cast_id"],
        "name": record["name"],
        "source": record["source"],
        "board_type": board_type,
        "limitation": limitation(board_type),
        "model": model,
        "schematic": record.get("schematic") or schematic(board_type),
        "bom": record.get("bom") or bom_lines(board_type),
        "weight_preview": record["weight_preview"],
        "board": board_spec(board_type),
        "performance": _performance(model, board_type),
        "cost_defaults": cost_defaults(board_type),
    }


def _performance(model: dict[str, Any], board_type: str) -> dict[str, Any]:
    architecture = model.get("architecture") or {}
    rom_bits = int(model.get("rom_bits") or 0)
    parts = performance_parts(board_type)
    flash_bits = int(parts["flash_bits"])
    return {
        "context": architecture.get("context"),
        "embed": architecture.get("embed"),
        "hidden": architecture.get("hidden"),
        "vocab": architecture.get("vocab"),
        "steps": model.get("steps"),
        "final_loss": model.get("final_loss"),
        "parameter_count": model.get("parameter_count"),
        "rom_bits": rom_bits,
        "rom_bytes": (rom_bits + 7) // 8,
        "weight_bits": 4,
        "flash_bits": flash_bits,
        "flash_bytes": parts["flash_bytes"],
        "flash_used_percent": round((rom_bits / flash_bits) * 100, 4) if flash_bits else 0,
        "fpga_logic_cells": parts["fpga_logic_cells"],
        "fpga_ebr_kbits": parts["fpga_ebr_kbits"],
        "fpga_spram_kbits": parts["fpga_spram_kbits"],
        "note": parts["note"],
    }


def _corpus_text(corpus_name: str) -> str:
    corpus = db.query_one("SELECT corpus_id, name FROM corpora WHERE name = %s", (corpus_name,))
    if corpus is None:
        raise HTTPException(status_code=404, detail=f"no Corpus named {corpus_name}")
    rows = db.query(
        "SELECT content FROM chunks WHERE corpus_id = %s ORDER BY chunk_id",
        (corpus["corpus_id"],),
    )
    text = "\n".join(str(row["content"]) for row in rows).strip()
    if len(text) < 40:
        raise HTTPException(
            status_code=400,
            detail=f"Corpus {corpus_name} has too little ingested text to cast. Ingest a source first.",
        )
    return text


def _resolve(body: CastRequest) -> tuple[str, dict[str, Any]]:
    chosen = [name for name, value in (("corpus_name", body.corpus_name), ("adapter_id", body.adapter_id), ("text", body.text)) if value]
    if len(chosen) != 1:
        raise HTTPException(
            status_code=400,
            detail="Send exactly one of corpus_name, adapter_id, or text.",
        )
    if body.text is not None:
        return body.text, {"kind": "text", "name": "pasted"}
    if body.corpus_name is not None:
        return _corpus_text(body.corpus_name), {"kind": "corpus", "name": body.corpus_name}
    adapter = db.query_one(
        "SELECT adapter_id, corpus_name, base_model_id, status FROM adapters WHERE adapter_id = %s",
        (body.adapter_id,),
    )
    if adapter is None:
        raise HTTPException(status_code=404, detail=f"no Adapter with adapter_id {body.adapter_id}")
    text = _corpus_text(str(adapter["corpus_name"]))
    return text, {
        "kind": "adapter",
        "name": str(adapter["adapter_id"]),
        "corpus_name": str(adapter["corpus_name"]),
        "base_model_id": str(adapter["base_model_id"]),
        "status": str(adapter["status"]),
    }


def _preview(model: dict[str, Any]) -> list[int]:
    values: list[int] = []
    for matrix in model["weights"].values():
        values.extend(int(value) for value in matrix["q"])
        if len(values) >= 256:
            break
    return values[:256]


@router.get("/casts/boards")
def list_cast_boards() -> list[dict[str, Any]]:
    return list_boards()


@router.post("/casts")
def create_cast(body: CastRequest) -> dict[str, Any]:
    if not known_board(body.board_type):
        raise HTTPException(
            status_code=400,
            detail="board_type must be usb-carrier or pcie-card.",
        )
    text, source = _resolve(body)
    try:
        model = train_and_harden(text, steps=body.steps)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    cast_id = str(uuid.uuid4())
    model["name"] = f"cast-{cast_id[:8]}"
    record = {
        "cast_id": cast_id,
        "name": model["name"],
        "source": source,
        "board_type": body.board_type,
        "model": model,
        "schematic": schematic(body.board_type),
        "bom": bom_lines(body.board_type),
        "weight_preview": _preview(model),
    }
    folder = _root() / cast_id
    folder.mkdir(parents=True, exist_ok=True)
    (folder / "cast.json").write_text(json.dumps(record), encoding="utf-8")
    (folder / "package.zip").write_bytes(build_zip(model, source, body.board_type))
    return _public(record)


@router.get("/casts")
def list_casts() -> list[dict[str, Any]]:
    root = casts_root()
    if not root.exists():
        return []
    records: list[dict[str, Any]] = []
    for path in sorted(root.glob("*/cast.json"), key=lambda item: item.stat().st_mtime, reverse=True):
        records.append(_public(json.loads(path.read_text(encoding="utf-8"))))
    return records


def _load(cast_id: str) -> dict[str, Any]:
    path = _record_path(cast_id)
    if not path.is_file():
        raise HTTPException(status_code=404, detail=f"no cast {cast_id}")
    return json.loads(path.read_text(encoding="utf-8"))


@router.get("/casts/{cast_id}")
def get_cast(cast_id: str) -> dict[str, Any]:
    return _public(_load(cast_id))


@router.get("/casts/{cast_id}/package")
def download_cast(cast_id: str) -> Response:
    _load(cast_id)
    payload = _zip_path(cast_id).read_bytes()
    return Response(
        content=payload,
        media_type="application/zip",
        headers={"Content-Disposition": f'attachment; filename="{cast_id}-pcbway.zip"'},
    )
