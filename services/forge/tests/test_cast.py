"""Board-scale casting: training, int4 hardening, and the PCBWay package.

These tests do not touch Postgres. Corpus and Adapter lookup is the route's job; the
pipeline itself takes text.
"""

from __future__ import annotations

import io
import json
import zipfile

from armada_forge.cast.board import bom_csv, cost_defaults, cpl_csv, gerber_files, schematic
from armada_forge.cast.model import train_and_harden
from armada_forge.cast.package import build_zip

CORPUS = (
    "The galley keeps a written watch. Flour, salt, and water rest on the lower shelf. "
    "The night cook signs the board before the lamp is trimmed. Bread comes out when the "
    "crust sounds hollow, and the log records the hour beside the oven."
) * 4


def test_cast_hardens_every_weight_to_int4() -> None:
    model = train_and_harden(CORPUS, steps=40, seed=3)
    assert model["parameter_count"] > 0
    assert model["rom_bits"] == model["parameter_count"] * 4
    assert model["final_loss"] > 0
    assert len(model["hardened_sample"]) > 12
    for matrix in model["weights"].values():
        assert matrix["q"]
        assert all(-7 <= int(value) <= 7 for value in matrix["q"])
        assert float(matrix["scale"]) > 0


def test_default_cast_continues_the_prompt_with_letters() -> None:
    model = train_and_harden(CORPUS, steps=1200, seed=7)
    continuation = model["hardened_sample"][12:]
    assert any(ch.isalpha() for ch in continuation), model["hardened_sample"]
    assert model["final_loss"] < 2.5


def test_cast_rejects_text_too_short_to_train() -> None:
    try:
        train_and_harden("too short", steps=40)
    except ValueError as exc:
        assert "paragraph" in str(exc)
    else:
        raise AssertionError("short text must not produce a cast")


def test_pcbway_package_contains_gerbers_drill_bom_and_cpl() -> None:
    model = train_and_harden(CORPUS, steps=40, seed=3)
    payload = build_zip(model, {"kind": "corpus", "name": "galley"})
    with zipfile.ZipFile(io.BytesIO(payload)) as archive:
        names = set(archive.namelist())
        assert "model/hardened-model.json" in names
        assert "rtl/weights.hex" in names
        assert "PCBWay-ORDER.txt" in names
        assert f"assembly/{model['name']}-BOM.csv" in names
        assert f"assembly/{model['name']}-CPL.csv" in names
        assert f"gerbers/{model['name']}-gerbers.zip" in names
        outline = archive.read(f"gerbers/{model['name']}.GKO").decode()
        drill = archive.read(f"gerbers/{model['name']}.TXT").decode()
        order = archive.read("PCBWay-ORDER.txt").decode()
        hardened = json.loads(archive.read("model/hardened-model.json"))
    assert "%MOMM*%" in outline and "M02*" in outline
    assert drill.startswith("M48") and drill.strip().endswith("M30")
    assert "does not fabricate a custom ASIC" in order
    assert hardened["weights"]["embed"]["q"]


def test_posted_text_cast_is_stored_and_downloadable(tmp_path, monkeypatch) -> None:
    monkeypatch.setenv("ARMADA_CASTS_ROOT", str(tmp_path))
    from armada_forge.cast.routes import CastRequest, create_cast, download_cast, get_cast, list_casts

    created = create_cast(CastRequest(text=CORPUS, steps=40))
    assert created["source"]["kind"] == "text"
    assert "weights" not in created["model"]
    assert "does not fabricate a custom ASIC" in created["limitation"]
    assert created["board"]["layers"] == 2
    assert created["performance"]["fpga_logic_cells"] == 5280
    assert created["performance"]["flash_bits"] == 16 * 1024 * 1024
    assert created["performance"]["rom_bits"] == created["model"]["rom_bits"]
    assert created["cost_defaults"]["currency"] == "USD"
    assert list_casts()[0]["cast_id"] == created["cast_id"]
    assert get_cast(created["cast_id"])["name"] == created["name"]
    package = download_cast(created["cast_id"])
    assert package.media_type == "application/zip"
    assert package.body[:2] == b"PK"


def test_gerber_set_and_assembly_tables_are_complete() -> None:
    files = gerber_files("cast-demo")
    assert set(files) == {
        "cast-demo.GTL",
        "cast-demo.GBL",
        "cast-demo.GTS",
        "cast-demo.GBS",
        "cast-demo.GTO",
        "cast-demo.GBO",
        "cast-demo.GKO",
        "cast-demo.TXT",
    }
    assert "Designator" in bom_csv() and "ICE40UP5K-SG48I" in bom_csv()
    assert cpl_csv().startswith("Designator,Footprint,Mid X,Mid Y")
    drawing = schematic()
    assert drawing["board_mm"] == [100.0, 70.0]
    parts = drawing["parts"]
    assert isinstance(parts, list)
    assert any(isinstance(part, dict) and part.get("ref") == "U1" for part in parts)
    fpga = next(part for part in parts if isinstance(part, dict) and part.get("ref") == "U1")
    assert fpga["mpn"] == "ICE40UP5K-SG48I"
    assert "5,280 logic cells" in fpga["specs"]
    assert "not a quote" in cost_defaults()["note"]
