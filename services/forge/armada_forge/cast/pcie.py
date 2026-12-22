"""PCBWay files for a low-profile PCIe card that carries the cast model.

The USB carrier FPGA has no PCIe link. This card uses an Artix-7 part in the CSG325
package, which brings out the GTP transceivers the PCIe block needs. The CSG324 package
does not. PCBWay fabricates the board. It does not fabricate the FPGA, and this package
does not contain a PCIe bitstream. The conversational BaseModel still does not fit.
The BOM, placement file, and viewer use the same placed parts. The copper is a review route.
"""

from __future__ import annotations

from armada_forge.cast.assembly import bom_csv as render_bom
from armada_forge.cast.assembly import bom_from_parts, cost_lines, cpl_csv as render_cpl

BOARD_W = 167.65
BOARD_H = 68.90


def _part(
    role: str,
    function: str,
    manufacturer: str,
    mpn: str,
    package: str,
    specs: list[str],
    description: str,
    unit_usd: float,
    notes: str = "",
    kind: str = "SMD",
) -> dict[str, object]:
    return {
        "role": role,
        "function": function,
        "manufacturer": manufacturer,
        "mpn": mpn,
        "package": package,
        "specs": specs,
        "description": description,
        "unit_usd": unit_usd,
        "notes": notes,
        "kind": kind,
    }


PART_CATALOG: dict[str, dict[str, object]] = {
    "J1": _part(
        "PCIe edge",
        "PCIe x1 gold fingers. The card takes 3.3 V, 12 V, the 100 MHz reference clock, and PERST from the slot.",
        "PCB",
        "PCIE-X1-EDGE",
        "Edge fingers",
        ["PCIe x1, 36 contacts", "3.3 V and 12 V from the slot", "Hard gold on the fingers", "Card thickness 1.57 mm"],
        "PCIe x1 gold fingers",
        0.0,
        "Hard gold on fingers",
        "PCB",
    ),
    "U1": _part(
        "PCIe FPGA",
        "The card chip. The CSG325 package brings out the GTP transceivers for the PCIe endpoint.",
        "AMD",
        "XC7A35T-1CSG325C",
        "CSG325",
        [
            "33,280 logic cells",
            "1,800 Kbit block RAM",
            "400 Kbit distributed RAM",
            "90 DSP slices",
            "PCIe Gen2 endpoint block",
            "4 GTP transceivers in CSG325",
            "Core rail is 1.0 V",
        ],
        "PCIe FPGA",
        32.0,
        "CSG325 brings out the GTP transceivers",
    ),
    "U2": _part(
        "SPI flash",
        "Stores the FPGA bitstream and the hardened weight image.",
        "Winbond",
        "W25Q128JVSIQ",
        "SOIC-8",
        ["128 Mbit, 16 Mbyte", "SPI flash", "2.7 V to 3.6 V"],
        "SPI flash",
        1.1,
    ),
    "U3": _part(
        "1.0 V regulator",
        "Makes the 1.0 V core rail for the FPGA. The buck needs the inductor, feedback divider, and soft-start capacitor.",
        "Texas Instruments",
        "TLV62130RGTR",
        "VQFN-16",
        ["1.0 V core rail", "3 A buck", "VQFN-16", "Feedback pin regulates to 0.8 V"],
        "1.0V buck",
        1.4,
    ),
    "U4": _part(
        "1.8 V regulator",
        "Makes the 1.8 V auxiliary rail for the FPGA.",
        "Texas Instruments",
        "TLV75518PDBVR",
        "SOT-23-5",
        ["Fixed 1.8 V output", "500 mA LDO", "SOT-23-5"],
        "1.8V regulator",
        0.35,
    ),
    "U5": _part(
        "1.2 V regulator",
        "Makes the 1.2 V MGTAVTT rail for the PCIe transceivers.",
        "Texas Instruments",
        "TLV75512PDBVR",
        "SOT-23-5",
        ["Fixed 1.2 V output", "500 mA LDO", "SOT-23-5"],
        "1.2V regulator",
        0.35,
    ),
    "L1": _part(
        "Buck inductor",
        "Output inductor for the 1.0 V buck.",
        "Coilcraft",
        "XFL4020-222MEC",
        "4x4mm",
        ["2.2 µH", "4 × 4 mm", "Shielded"],
        "2.2uH inductor",
        0.85,
    ),
    "J2": _part(
        "JTAG header",
        "Fourteen-pin header for FPGA configuration and debug.",
        "Samtec",
        "TSW-107-07-G-D",
        "2x7 2.54mm",
        ["2×7 header", "2.54 mm pitch", "Through-hole"],
        "JTAG header",
        0.55,
        kind="THT",
    ),
    "D1": _part("Power LED", "Lights when the 3.3 V rail is present.", "Lite-On", "LTST-C190GKT", "0603", ["Green LED", "0603"], "Green LED", 0.03),
    "FB1": _part("Core ferrite", "Separates the 1.0 V core rail from the transceiver 1.0 V rail.", "Murata", "BLM18PG121SN1D", "0603", ["120 Ω at 100 MHz", "0603"], "Ferrite bead", 0.04),
    "FB2": _part("Auxiliary ferrite", "Filters the 1.8 V rail into the transceiver auxiliary supply.", "Murata", "BLM18PG121SN1D", "0603", ["120 Ω at 100 MHz", "0603"], "Ferrite bead", 0.04),
    "R1": _part("Config pull-up", "Pulls the FPGA PROGRAM_B pin high.", "Yageo", "RC0603FR-074K7L", "0603", ["4.7 kΩ", "1%", "0603"], "4.7k", 0.01),
    "R2": _part("LED resistor", "Sets the power-LED current.", "Yageo", "RC0603FR-071KL", "0603", ["1 kΩ", "1%", "0603"], "1k", 0.01),
    "R3": _part("Buck feedback top", "Upper resistor of the 1.0 V feedback divider.", "Yageo", "RC0603FR-0751KL", "0603", ["51 kΩ", "1%", "0603"], "51k", 0.01, "Sets 1.0 V with R4"),
    "R4": _part("Buck feedback bottom", "Lower resistor of the 1.0 V feedback divider.", "Yageo", "RC0603FR-07200KL", "0603", ["200 kΩ", "1%", "0603"], "200k", 0.01, "Sets 1.0 V with R3"),
    "R5": _part("Power-good pull-up", "Pulls the buck power-good pin up.", "Yageo", "RC0603FR-07100KL", "0603", ["100 kΩ", "1%", "0603"], "100k", 0.01),
    "R6": _part("Mode strap", "Pulls FPGA mode pin M0 high for master SPI configuration.", "Yageo", "RC0603FR-074K7L", "0603", ["4.7 kΩ", "1%", "0603"], "4.7k", 0.01, "M0 high"),
    "R7": _part("Mode strap", "Pulls FPGA mode pin M1 low for master SPI configuration.", "Yageo", "RC0603FR-074K7L", "0603", ["4.7 kΩ", "1%", "0603"], "4.7k", 0.01, "M1 low"),
    "R8": _part("Mode strap", "Pulls FPGA mode pin M2 low for master SPI configuration.", "Yageo", "RC0603FR-074K7L", "0603", ["4.7 kΩ", "1%", "0603"], "4.7k", 0.01, "M2 low"),
    "C1": _part("PCIe TX coupling", "AC-coupling capacitor on the card transmit pair.", "Yageo", "CC0402KRX7R9BB104", "0402", ["100 nF", "50 V", "X7R", "0402"], "100nF 50V", 0.01, "PCIe TX AC coupling"),
    "C2": _part("PCIe TX coupling", "AC-coupling capacitor on the card transmit pair.", "Yageo", "CC0402KRX7R9BB104", "0402", ["100 nF", "50 V", "X7R", "0402"], "100nF 50V", 0.01, "PCIe TX AC coupling"),
    "C3": _part("Flash bypass", "Decouples the SPI flash.", "Yageo", "CC0603KRX7R9BB104", "0603", ["100 nF", "50 V", "X7R", "0603"], "100nF 50V", 0.01),
    "C4": _part("12 V bulk", "Bulk capacitor on the slot 12 V rail.", "Samsung", "CL21A106KAYNNNE", "0805", ["10 µF", "25 V", "X5R", "0805"], "10uF 25V", 0.05),
    "C5": _part("3.3 V bulk", "Bulk capacitor on the slot 3.3 V rail.", "Samsung", "CL21A106KAYNNNE", "0805", ["10 µF", "25 V", "X5R", "0805"], "10uF 25V", 0.05),
    "C6": _part("1.0 V bulk", "Bulk capacitor on the 1.0 V core rail.", "Samsung", "CL21A226MAYNNNE", "0805", ["22 µF", "25 V", "X5R", "0805"], "22uF 25V", 0.08),
    "C7": _part("Core bypass", "Decouples FPGA VCCINT.", "Yageo", "CC0603KRX7R9BB104", "0603", ["100 nF", "50 V", "X7R", "0603"], "100nF 50V", 0.01),
    "C8": _part("Core bypass", "Decouples FPGA VCCINT.", "Yageo", "CC0603KRX7R9BB104", "0603", ["100 nF", "50 V", "X7R", "0603"], "100nF 50V", 0.01),
    "C9": _part("Core bypass", "Decouples FPGA VCCINT.", "Yageo", "CC0603KRX7R9BB104", "0603", ["100 nF", "50 V", "X7R", "0603"], "100nF 50V", 0.01),
    "C10": _part("Core bypass", "Decouples FPGA VCCINT.", "Yageo", "CC0603KRX7R9BB104", "0603", ["100 nF", "50 V", "X7R", "0603"], "100nF 50V", 0.01),
    "C11": _part("Transceiver bypass", "Decouples MGTAVCC.", "Yageo", "CC0603KRX7R9BB104", "0603", ["100 nF", "50 V", "X7R", "0603"], "100nF 50V", 0.01),
    "C12": _part("1.2 V bulk", "Bulk capacitor on MGTAVTT.", "Samsung", "CL10A106KP8NNNC", "0603", ["10 µF", "10 V", "X5R", "0603"], "10uF 10V", 0.04),
    "C13": _part("1.2 V bypass", "Decouples MGTAVTT.", "Yageo", "CC0603KRX7R9BB104", "0603", ["100 nF", "50 V", "X7R", "0603"], "100nF 50V", 0.01),
    "C14": _part("1.2 V bypass", "Decouples MGTAVTT.", "Yageo", "CC0603KRX7R9BB104", "0603", ["100 nF", "50 V", "X7R", "0603"], "100nF 50V", 0.01),
    "C15": _part("1.8 V bulk", "Bulk capacitor on the 1.8 V rail.", "Samsung", "CL10A475KP8NNNC", "0603", ["4.7 µF", "10 V", "X5R", "0603"], "4.7uF 10V", 0.03),
    "C16": _part("1.8 V bypass", "Decouples VCCAUX.", "Yageo", "CC0603KRX7R9BB104", "0603", ["100 nF", "50 V", "X7R", "0603"], "100nF 50V", 0.01),
    "C17": _part("1.8 V bypass", "Decouples VCCAUX.", "Yageo", "CC0603KRX7R9BB104", "0603", ["100 nF", "50 V", "X7R", "0603"], "100nF 50V", 0.01),
    "C18": _part("3.3 V bypass", "Decouples FPGA VCCO.", "Yageo", "CC0603KRX7R9BB104", "0603", ["100 nF", "50 V", "X7R", "0603"], "100nF 50V", 0.01),
    "C19": _part("Buck input bypass", "High-frequency bypass on the buck input.", "Yageo", "CC0603KRX7R9BB104", "0603", ["100 nF", "50 V", "X7R", "0603"], "100nF 50V", 0.01),
    "C20": _part("Buck soft-start", "Sets the buck soft-start time.", "Yageo", "CC0603KRX7R9BB332", "0603", ["3.3 nF", "50 V", "X7R", "0603"], "3.3nF 50V", 0.01),
}

PLACEMENTS: list[tuple[str, str, float, float, float, float]] = [
    ("J1", "PCIe x1", 28.0, 6.0, 36.0, 8.0),
    ("U3", "1.0 V", 58.0, 18.0, 4.0, 4.0),
    ("L1", "2.2uH", 66.0, 18.0, 4.0, 4.0),
    ("U5", "1.2 V", 76.0, 18.0, 3.0, 3.0),
    ("U4", "1.8 V", 88.0, 18.0, 3.0, 3.0),
    ("U1", "XC7A35T", 118.0, 36.0, 15.0, 15.0),
    ("U2", "W25Q128", 148.0, 36.0, 5.0, 6.0),
    ("J2", "JTAG", 148.0, 58.0, 17.8, 5.1),
    ("D1", "LED", 156.0, 48.0, 1.6, 0.8),
    ("FB1", "Ferrite", 70.0, 28.0, 1.6, 0.8),
    ("FB2", "Ferrite", 96.0, 28.0, 1.6, 0.8),
    ("R1", "4.7k", 136.0, 50.0, 1.6, 0.8),
    ("R2", "1k", 150.0, 48.0, 1.6, 0.8),
    ("R3", "51k", 58.0, 12.0, 1.6, 0.8),
    ("R4", "200k", 62.0, 12.0, 1.6, 0.8),
    ("R5", "100k", 66.0, 12.0, 1.6, 0.8),
    ("R6", "4.7k", 108.0, 50.0, 1.6, 0.8),
    ("R7", "4.7k", 112.0, 50.0, 1.6, 0.8),
    ("R8", "4.7k", 116.0, 50.0, 1.6, 0.8),
    ("C1", "100nF", 40.0, 14.0, 1.0, 0.5),
    ("C2", "100nF", 44.0, 14.0, 1.0, 0.5),
    ("C3", "100nF", 148.0, 28.0, 1.6, 0.8),
    ("C4", "10uF", 50.0, 12.0, 2.0, 1.25),
    ("C5", "10uF", 50.0, 24.0, 2.0, 1.25),
    ("C6", "22uF", 66.0, 24.0, 2.0, 1.25),
    ("C7", "100nF", 108.0, 26.0, 1.6, 0.8),
    ("C8", "100nF", 128.0, 26.0, 1.6, 0.8),
    ("C9", "100nF", 108.0, 46.0, 1.6, 0.8),
    ("C10", "100nF", 128.0, 46.0, 1.6, 0.8),
    ("C11", "100nF", 108.0, 36.0, 1.6, 0.8),
    ("C12", "10uF", 76.0, 26.0, 2.0, 1.25),
    ("C13", "100nF", 82.0, 26.0, 1.6, 0.8),
    ("C14", "100nF", 108.0, 42.0, 1.6, 0.8),
    ("C15", "4.7uF", 88.0, 26.0, 1.6, 0.8),
    ("C16", "100nF", 92.0, 26.0, 1.6, 0.8),
    ("C17", "100nF", 128.0, 50.0, 1.6, 0.8),
    ("C18", "100nF", 134.0, 36.0, 1.6, 0.8),
    ("C19", "100nF", 54.0, 18.0, 1.6, 0.8),
    ("C20", "3.3nF", 54.0, 22.0, 1.6, 0.8),
]

MECHANICAL: list[dict[str, object]] = [
    {
        "designators": "BR1",
        "quantity": 1,
        "manufacturer": "Generic",
        "mpn": "LP-PCIE-BRACKET",
        "description": "Low-profile bracket",
        "package": "Bracket",
        "kind": "Mechanical",
        "notes": "Fits the slot bracket holes. Not placed by the pick-and-place file.",
        "unit_usd": 1.2,
    }
]


def board_spec() -> dict[str, object]:
    return {
        "board_type": "pcie-card",
        "name": "PCIe card",
        "form_factor": "Low-profile, half-length PCIe",
        "connector": "PCIe x1",
        "width_mm": BOARD_W,
        "height_mm": BOARD_H,
        "layers": 4,
        "material": "FR-4",
        "thickness_mm": 1.57,
        "copper_oz": 1,
        "finish_note": "The viewer, BOM, and placement file list the same parts. Specify hard gold on the PCIe fingers and 1.57 mm board thickness. Review the Gerbers before ordering. The copper is a review route.",
    }


def bom_lines() -> list[dict[str, object]]:
    return bom_from_parts(schematic()["parts"], MECHANICAL)  # type: ignore[arg-type]


def cost_defaults() -> dict[str, object]:
    return {
        "currency": "USD",
        "note": "Planning estimate only, not a quote. Confirm the live price on PCBWay before ordering.",
        "fab_setup_usd": 15.0,
        "fab_per_board_usd": 6.5,
        "assembly_per_board_usd": 14.0,
        "lines": cost_lines(bom_lines()),
    }


def performance_parts() -> dict[str, object]:
    flash_bits = 128 * 1024 * 1024
    return {
        "flash_bits": flash_bits,
        "flash_bytes": flash_bits // 8,
        "fpga_logic_cells": 33280,
        "fpga_ebr_kbits": 1800,
        "fpga_spram_kbits": 0,
        "note": (
            "These figures describe the board-scale character model and the PCIe card parts. "
            "They are not BaseModel throughput. The package does not include a PCIe bitstream."
        ),
    }


def schematic() -> dict[str, object]:
    parts = []
    for ref, label, x, y, w, h in PLACEMENTS:
        item = {"ref": ref, "label": label, "x": x, "y": y, "w": w, "h": h, **PART_CATALOG[ref]}
        if ref == "J1":
            item["assemble"] = False
        parts.append(item)
    return {
        "board_mm": [BOARD_W, BOARD_H],
        "parts": parts,
        "nets": [
            {"name": "12V", "points": [[28.0, 6.0], [50.0, 12.0], [58.0, 18.0]]},
            {"name": "3V3", "points": [[28.0, 6.0], [50.0, 24.0], [88.0, 18.0], [134.0, 36.0]]},
            {"name": "1V0", "points": [[58.0, 18.0], [66.0, 18.0], [66.0, 24.0], [70.0, 28.0], [118.0, 36.0]]},
            {"name": "1V2", "points": [[76.0, 18.0], [76.0, 26.0], [108.0, 42.0]]},
            {"name": "1V8", "points": [[88.0, 18.0], [88.0, 26.0], [96.0, 28.0], [118.0, 36.0]]},
            {"name": "PCIE", "points": [[28.0, 6.0], [40.0, 14.0], [118.0, 36.0]]},
            {"name": "SPI", "points": [[118.0, 36.0], [148.0, 36.0]]},
            {"name": "JTAG", "points": [[118.0, 36.0], [148.0, 58.0]]},
            {"name": "LED", "points": [[150.0, 48.0], [156.0, 48.0]]},
        ],
    }


def gerber_files(model_name: str) -> dict[str, str]:
    pads = _pads()
    traces = _traces()
    prefix = model_name
    return {
        f"{prefix}.GTL": _copper(pads, traces, "TopCopper"),
        f"{prefix}.G1": _plane("Inner1-GND"),
        f"{prefix}.G2": _plane("Inner2-PWR"),
        f"{prefix}.GBL": _copper(pads, traces, "BottomCopper"),
        f"{prefix}.GTS": _mask(pads),
        f"{prefix}.GBS": _mask(pads),
        f"{prefix}.GTO": _silk(model_name),
        f"{prefix}.GBO": _header("BottomSilk") + "M02*\n",
        f"{prefix}.GKO": _outline(),
        f"{prefix}.TXT": _drill(pads),
    }


def bom_csv() -> str:
    return render_bom(bom_lines())


def cpl_csv() -> str:
    return render_cpl(schematic()["parts"])  # type: ignore[arg-type]


def order_lines() -> list[str]:
    return [
        "Board: low-profile half-length PCIe card.",
        "Layers: 4. Material: FR-4. Thickness: 1.57 mm. Copper: 1 oz.",
        "Connector: PCIe x1. Finish the fingers in hard gold.",
        "The FPGA is XC7A35T-1CSG325C. The CSG324 package does not bring out the PCIe transceivers.",
        "The USB carrier FPGA cannot replace it: that part has no PCIe link.",
        "The BOM and placement file list every assembled part on the viewer.",
        "The low-profile bracket is on the BOM and is not a pick-and-place part.",
        "This zip does not contain a PCIe endpoint bitstream.",
        "The copper is a review route.",
    ]


def _pads() -> list[dict[str, float]]:
    pads: list[dict[str, float]] = []
    for ref, _label, x, y, w, h in PLACEMENTS:
        if ref == "J1":
            continue
        if ref == "J2":
            for row in range(2):
                for col in range(7):
                    pads.append({"x": x - 7.62 + col * 2.54, "y": y - 1.27 + row * 2.54, "w": 1.7, "h": 1.7, "drill": 1.0})
            continue
        pads.append({"x": x, "y": y, "w": w, "h": h, "drill": 0.0})
    for i in range(18):
        pads.append({"x": 12.0 + i * 1.0, "y": 2.2, "w": 0.7, "h": 2.4, "drill": 0.0})
    for x, y in ((6.0, 62.0), (6.0, 8.0)):
        pads.append({"x": x, "y": y, "w": 3.2, "h": 3.2, "drill": 3.2})
    return pads


def _traces() -> list[tuple[float, float, float, float]]:
    traces = [
        (28.0, 6.0, 118.0, 36.0),
        (118.0, 36.0, 148.0, 36.0),
        (28.0, 6.0, 58.0, 18.0),
        (58.0, 18.0, 66.0, 18.0),
        (28.0, 6.0, 76.0, 18.0),
        (28.0, 6.0, 88.0, 18.0),
        (66.0, 18.0, 70.0, 28.0),
        (70.0, 28.0, 118.0, 36.0),
        (118.0, 36.0, 148.0, 58.0),
    ]
    for ref, _label, x, y, _w, _h in PLACEMENTS:
        if ref.startswith(("C", "R", "F", "D", "L")):
            traces.append((x, y, 118.0 if ref.startswith(("C", "L")) else x, 36.0 if ref.startswith(("C", "L")) else y))
    return traces


def _header(name: str) -> str:
    return f"G04 {name}*\n%FSLAX46Y46*%\n%MOMM*%\n%LPD*%\n"


def _xy(x: float, y: float) -> str:
    return f"X{int(round(x * 1_000_000)):010d}Y{int(round(y * 1_000_000)):010d}"


def _sizes(pads: list[dict[str, float]], grow: float = 0.0) -> list[tuple[float, float]]:
    sizes: list[tuple[float, float]] = []
    for pad in pads:
        size = (round(pad["w"] + grow, 3), round(pad["h"] + grow, 3))
        if size not in sizes:
            sizes.append(size)
    return sizes


def _copper(pads: list[dict[str, float]], traces: list[tuple[float, float, float, float]], name: str) -> str:
    sizes = _sizes(pads)
    body = _header(name) + "%ADD10C,0.20000*%\n"
    for index, (width, height) in enumerate(sizes, start=11):
        body += f"%ADD{index}R,{width:.4f}X{height:.4f}*%\n"
    for pad in pads:
        size = (round(pad["w"], 3), round(pad["h"], 3))
        body += f"D{11 + sizes.index(size)}*\n{_xy(pad['x'], pad['y'])}D03*\n"
    if name == "TopCopper":
        for x1, y1, x2, y2 in traces:
            body += f"D10*\n{_xy(x1, y1)}D02*\n{_xy(x2, y2)}D01*\n"
    return body + "M02*\n"


def _plane(name: str) -> str:
    return _header(name) + "G04 review plane*\nM02*\n"


def _mask(pads: list[dict[str, float]]) -> str:
    sizes = _sizes(pads, 0.1)
    body = _header("Mask")
    for index, (width, height) in enumerate(sizes, start=11):
        body += f"%ADD{index}R,{width:.4f}X{height:.4f}*%\n"
    for pad in pads:
        size = (round(pad["w"] + 0.1, 3), round(pad["h"] + 0.1, 3))
        body += f"D{11 + sizes.index(size)}*\n{_xy(pad['x'], pad['y'])}D03*\n"
    return body + "M02*\n"


def _silk(model_name: str) -> str:
    body = _header("TopSilk") + "%ADD10C,0.15000*%\nD10*\n"
    body += f"{_xy(70.0, 62.0)}D02*\n{_xy(120.0, 62.0)}D01*\n"
    body += f"G04 {model_name} PCIe*\n"
    for ref, _label, x, y, _w, _h in PLACEMENTS:
        body += f"G04 {ref} at {x:.1f},{y:.1f}*\n"
    return body + "M02*\n"


def _outline() -> str:
    points = [
        (0.0, 0.0),
        (14.0, 0.0),
        (14.0, 4.0),
        (18.5, 4.0),
        (18.5, 0.0),
        (BOARD_W, 0.0),
        (BOARD_W, BOARD_H),
        (0.0, BOARD_H),
        (0.0, 0.0),
    ]
    body = _header("Outline") + "%ADD10C,0.10000*%\nD10*\n"
    body += f"{_xy(*points[0])}D02*\n"
    for point in points[1:]:
        body += f"{_xy(*point)}D01*\n"
    return body + "M02*\n"


def _drill(pads: list[dict[str, float]]) -> str:
    body = "M48\nMETRIC,TZ\nT1C3.200\nT2C1.000\n%\n"
    holes = {"3.2": "T1", "1.0": "T2"}
    current = ""
    for pad in pads:
        if pad["drill"] <= 0:
            continue
        tool = holes[f"{pad['drill']:.1f}"]
        if tool != current:
            body += f"{tool}\n"
            current = tool
        body += f"X{pad['x']:.3f}Y{pad['y']:.3f}\n"
    return body + "M30\n"
