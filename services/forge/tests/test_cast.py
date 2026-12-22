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
    assert created["board_type"] == "usb-carrier"
    assert created["board"]["layers"] == 2
    assert created["board"]["width_mm"] == 100.0
    assert created["performance"]["fpga_logic_cells"] == 5280
    assert any(line["mpn"] == "USBLC6-2SC6" for line in created["bom"])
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
    refs = {part["ref"] for part in parts if isinstance(part, dict)}
    assert {"C1", "C13", "R1", "R5", "D1", "U6", "J2"} <= refs
    assert "RC0603FR-075K1L" in bom_csv()
    assert "USBLC6-2SC6" in bom_csv()
    assert "C13,0603," in cpl_csv()
    assert "D1,0603," in cpl_csv()
    assert "J2,1x6 2.54mm," in cpl_csv()


def test_pcie_card_package_uses_the_x1_outline_and_artix_fpga() -> None:
    from armada_forge.cast.pcie import bom_csv as pcie_bom
    from armada_forge.cast.pcie import gerber_files as pcie_gerbers
    from armada_forge.cast.pcie import schematic as pcie_schematic

    model = train_and_harden(CORPUS, steps=40, seed=3)
    payload = build_zip(model, {"kind": "corpus", "name": "galley"}, "pcie-card")
    with zipfile.ZipFile(io.BytesIO(payload)) as archive:
        names = set(archive.namelist())
        order = archive.read("PCBWay-ORDER.txt").decode()
        outline = archive.read(f"gerbers/{model['name']}.GKO").decode()
    assert f"gerbers/{model['name']}.G1" in names
    assert f"gerbers/{model['name']}.G2" in names
    assert "PCIe x1" in order
    assert "does not contain a PCIe endpoint bitstream" in order
    assert "does not fabricate a custom ASIC" in order
    assert "M02*" in outline
    files = pcie_gerbers("cast-pcie")
    assert "cast-pcie.G1" in files and "cast-pcie.TXT" in files
    assert "XC7A35T-1CSG325C" in pcie_bom()
    assert "XC7A35T-1CSG324C" not in pcie_bom()
    assert "TLV75512PDBVR" in pcie_bom()
    assert "BLM18PG121SN1D" in pcie_bom()
    assert "XFL4020-222MEC" in pcie_bom()
    assert "LP-PCIE-BRACKET" in pcie_bom()
    assert "ICE40UP5K" not in pcie_bom()
    drawing = pcie_schematic()
    assert drawing["board_mm"] == [167.65, 68.90]
    fpga = next(part for part in drawing["parts"] if part["ref"] == "U1")
    assert fpga["mpn"] == "XC7A35T-1CSG325C"
    refs = {part["ref"] for part in drawing["parts"]}
    assert {"C1", "C20", "R1", "R8", "FB1", "U5", "D1", "L1", "J2"} <= refs
    from armada_forge.cast.pcie import cpl_csv as pcie_cpl

    assert "C1,0402," in pcie_cpl()
    assert "U5,SOT-23-5," in pcie_cpl()
    assert "L1,4x4mm," in pcie_cpl()
    assert "J1," not in pcie_cpl()
    assert "BR1," not in pcie_cpl()


def test_pcie_cast_is_stored_and_an_unknown_board_is_rejected(tmp_path, monkeypatch) -> None:
    monkeypatch.setenv("ARMADA_CASTS_ROOT", str(tmp_path))
    from fastapi import HTTPException

    from armada_forge.cast.routes import CastRequest, create_cast, list_cast_boards

    boards = {item["board_type"] for item in list_cast_boards()}
    assert boards == {"usb-carrier", "pcie-card"}
    created = create_cast(CastRequest(text=CORPUS, steps=40, board_type="pcie-card"))
    assert created["board_type"] == "pcie-card"
    assert created["board"]["layers"] == 4
    assert created["board"]["width_mm"] == 167.65
    assert created["performance"]["fpga_logic_cells"] == 33280
    assert created["performance"]["flash_bits"] == 128 * 1024 * 1024
    assert created["performance"]["fpga_spram_kbits"] == 0
    assert "PCIe bitstream" in created["limitation"]
    assert created["schematic"]["board_mm"] == [167.65, 68.90]
    assert any(line["mpn"] == "XFL4020-222MEC" for line in created["bom"])
    assert any(line["designators"] == "BR1" for line in created["bom"])
    try:
        create_cast(CastRequest(text=CORPUS, steps=40, board_type="mxm"))
    except HTTPException as exc:
        assert exc.status_code == 400
        assert "pcie-card" in str(exc.detail)
    else:
        raise AssertionError("an unknown board type must not produce a cast")


def test_a_cast_saved_without_a_board_type_loads_as_the_usb_carrier(tmp_path, monkeypatch) -> None:
    monkeypatch.setenv("ARMADA_CASTS_ROOT", str(tmp_path))
    from armada_forge.cast.board import schematic
    from armada_forge.cast.routes import get_cast

    cast_id = "legacy-cast"
    folder = tmp_path / cast_id
    folder.mkdir()
    record = {
        "cast_id": cast_id,
        "name": "cast-legacy",
        "source": {"kind": "text", "name": "pasted"},
        "model": {
            "name": "cast-legacy",
            "architecture": {"context": 8, "embed": 8, "hidden": 24, "vocab": 20},
            "steps": 40,
            "final_loss": 1.2,
            "parameter_count": 10,
            "rom_bits": 40,
            "hardened_sample": "The galley keeps",
        },
        "schematic": schematic(),
        "weight_preview": [1, -2],
    }
    (folder / "cast.json").write_text(json.dumps(record), encoding="utf-8")
    loaded = get_cast(cast_id)
    assert loaded["board_type"] == "usb-carrier"
    assert loaded["board"]["layers"] == 2
    assert loaded["performance"]["fpga_logic_cells"] == 5280
