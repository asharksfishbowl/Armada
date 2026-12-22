"""PCBWay files for a low-profile PCIe card that carries the cast model.

The USB carrier FPGA has no PCIe link. This card uses an Artix-7 part with a PCIe
endpoint block, a x1 edge connector, and slot power. PCBWay fabricates the board.
It does not fabricate the FPGA, and this package does not contain a PCIe bitstream.
The conversational BaseModel still does not fit on the card.
"""

from __future__ import annotations

BOARD_W = 167.65
BOARD_H = 68.90

PART_CATALOG: dict[str, dict[str, object]] = {
    "J1": {
        "role": "PCIe edge",
        "function": "PCIe x1 gold fingers. The card takes 3.3 V and 12 V from the slot.",
        "manufacturer": "PCB",
        "mpn": "PCIE-X1-EDGE",
        "package": "Edge fingers",
        "specs": ["PCIe x1", "3.3 V and 12 V from the slot", "Hard gold on the fingers"],
    },
    "U1": {
        "role": "PCIe FPGA",
        "function": "The card chip. It holds the PCIe endpoint and runs the cast model.",
        "manufacturer": "AMD",
        "mpn": "XC7A35T-1CSG324C",
        "package": "CSG324",
        "specs": [
            "33,280 logic cells",
            "1,800 Kbit block RAM",
            "PCIe Gen2 endpoint block",
            "Core rail is 1.0 V",
        ],
    },
    "U2": {
        "role": "SPI flash",
        "function": "Stores the FPGA bitstream and the hardened weight image.",
        "manufacturer": "Winbond",
        "mpn": "W25Q128JVSIQ",
        "package": "SOIC-8",
        "specs": ["128 Mbit, 16 Mbyte", "SPI flash", "2.7 V to 3.6 V"],
    },
    "U3": {
        "role": "1.0 V regulator",
        "function": "Makes the 1.0 V core rail for the FPGA.",
        "manufacturer": "Texas Instruments",
        "mpn": "TLV62130RGTR",
        "package": "VQFN-16",
        "specs": ["1.0 V core rail", "3 A buck", "VQFN-16"],
    },
    "U4": {
        "role": "1.8 V regulator",
        "function": "Makes the 1.8 V auxiliary rail for the FPGA.",
        "manufacturer": "Texas Instruments",
        "mpn": "TLV75518PDBVR",
        "package": "SOT-23-5",
        "specs": ["Fixed 1.8 V output", "500 mA LDO", "SOT-23-5"],
    },
}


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
        "thickness_mm": 1.6,
        "copper_oz": 1,
        "finish_note": "Review the Gerbers in the PCBWay viewer before ordering. Specify hard gold on the PCIe fingers.",
    }


def cost_defaults() -> dict[str, object]:
    return {
        "currency": "USD",
        "note": "Planning estimate only, not a quote. Confirm the live price on PCBWay before ordering.",
        "fab_setup_usd": 15.0,
        "fab_per_board_usd": 6.5,
        "assembly_per_board_usd": 14.0,
        "lines": [
            {"id": "U1", "label": "U1 XC7A35T", "quantity": 1, "unit_usd": 28.0},
            {"id": "U2", "label": "U2 W25Q128", "quantity": 1, "unit_usd": 1.1},
            {"id": "U3", "label": "U3 1.0 V buck", "quantity": 1, "unit_usd": 1.4},
            {"id": "U4", "label": "U4 1.8 V LDO", "quantity": 1, "unit_usd": 0.35},
            {"id": "bracket", "label": "Low-profile bracket", "quantity": 1, "unit_usd": 1.2},
            {"id": "passives", "label": "Capacitors and resistors", "quantity": 8, "unit_usd": 0.02},
        ],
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
    return {
        "board_mm": [BOARD_W, BOARD_H],
        "parts": [
            _part("J1", "PCIe x1", 28.0, 6.0, 36.0, 8.0),
            _part("U3", "1.0 V", 78.0, 18.0, 4.0, 4.0),
            _part("U4", "1.8 V", 92.0, 18.0, 3.0, 3.0),
            _part("U1", "XC7A35T", 112.0, 36.0, 15.0, 15.0),
            _part("U2", "W25Q128", 142.0, 36.0, 5.0, 6.0),
        ],
        "nets": [
            {"name": "12V", "points": [[28.0, 6.0], [78.0, 6.0], [78.0, 18.0]]},
            {"name": "3V3", "points": [[28.0, 6.0], [92.0, 6.0], [92.0, 18.0]]},
            {"name": "PCIE", "points": [[28.0, 6.0], [28.0, 36.0], [112.0, 36.0]]},
            {"name": "SPI", "points": [[112.0, 36.0], [142.0, 36.0]]},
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
        f"{prefix}.TXT": _drill(),
    }


def bom_csv() -> str:
    rows = [
        "Item #,Designator,Qty,Manufacturer,Mfg Part #,Description / Value,Package/Footprint,Type,Your Instructions / Notes",
        "1,C1 C2 C3 C4,4,Yageo,CC0603KRX7R9BB104,100nF 50V,0603,SMD,",
        "2,J1,1,PCB,PCIE-X1-EDGE,PCIe x1 gold fingers,Edge,PCB,Hard gold on fingers",
        "3,U1,1,AMD,XC7A35T-1CSG324C,PCIe FPGA,CSG324,SMD,Core is 1.0V",
        "4,U2,1,Winbond,W25Q128JVSIQ,SPI flash,SOIC-8,SMD,",
        "5,U3,1,Texas Instruments,TLV62130RGTR,1.0V buck,VQFN-16,SMD,",
        "6,U4,1,Texas Instruments,TLV75518PDBVR,1.8V regulator,SOT-23-5,SMD,",
        "7,BR1,1,Generic,LP-PCIE-BRACKET,Low-profile bracket,Bracket,Mechanical,",
    ]
    return "\n".join(rows) + "\n"


def cpl_csv() -> str:
    rows = [
        "Designator,Footprint,Mid X,Mid Y,TB,Rotation,Comment",
        "U3,VQFN-16,78.000,18.000,T,0.0,TLV62130",
        "U4,SOT-23-5,92.000,18.000,T,0.0,TLV75518",
        "U1,CSG324,112.000,36.000,T,0.0,XC7A35T",
        "U2,SOIC-8,142.000,36.000,T,0.0,W25Q128",
    ]
    return "\n".join(rows) + "\n"


def order_lines() -> list[str]:
    return [
        "Board: low-profile half-length PCIe card.",
        "Layers: 4. Material: FR-4. Thickness: 1.6 mm. Copper: 1 oz.",
        "Connector: PCIe x1. Finish the fingers in hard gold.",
        "The FPGA is XC7A35T. The USB carrier FPGA cannot replace it: that part has no PCIe link.",
        "This zip does not contain a PCIe endpoint bitstream.",
    ]


def _part(ref: str, label: str, x: float, y: float, w: float, h: float) -> dict[str, object]:
    return {"ref": ref, "label": label, "x": x, "y": y, "w": w, "h": h, **PART_CATALOG[ref]}


def _pads() -> list[tuple[float, float]]:
    pads = [(112.0, 36.0), (142.0, 36.0), (78.0, 18.0), (92.0, 18.0)]
    for i in range(18):
        pads.append((12.0 + i * 1.0, 2.2))
    return pads


def _traces() -> list[tuple[float, float, float, float]]:
    return [
        (28.0, 6.0, 112.0, 36.0),
        (112.0, 36.0, 142.0, 36.0),
        (28.0, 6.0, 78.0, 18.0),
        (28.0, 6.0, 92.0, 18.0),
    ]


def _header(name: str) -> str:
    return f"G04 {name}*\n%FSLAX46Y46*%\n%MOMM*%\n%LPD*%\n"


def _xy(x: float, y: float) -> str:
    return f"X{int(round(x * 1_000_000)):010d}Y{int(round(y * 1_000_000)):010d}"


def _copper(pads: list[tuple[float, float]], traces: list[tuple[float, float, float, float]], name: str) -> str:
    body = _header(name) + "%ADD10C,0.20000*%\n%ADD11R,1.6000X0.8000*%\n"
    for x, y in pads:
        body += f"D11*\n{_xy(x, y)}D03*\n"
    if name == "TopCopper":
        for x1, y1, x2, y2 in traces:
            body += f"D10*\n{_xy(x1, y1)}D02*\n{_xy(x2, y2)}D01*\n"
    return body + "M02*\n"


def _plane(name: str) -> str:
    return _header(name) + "G04 review plane*\nM02*\n"


def _mask(pads: list[tuple[float, float]]) -> str:
    body = _header("Mask") + "%ADD11R,1.7000X0.9000*%\n"
    for x, y in pads:
        body += f"D11*\n{_xy(x, y)}D03*\n"
    return body + "M02*\n"


def _silk(model_name: str) -> str:
    body = _header("TopSilk") + "%ADD10C,0.15000*%\nD10*\n"
    body += f"{_xy(70.0, 62.0)}D02*\n{_xy(120.0, 62.0)}D01*\n"
    body += f"G04 {model_name} PCIe*\n"
    return body + "M02*\n"


def _outline() -> str:
    # Low-profile half-length outline with an x1 key notch on the finger edge.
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


def _drill() -> str:
    body = "M48\nMETRIC,TZ\nT1C3.200\n%\nT1\n"
    for x, y in ((6.0, 62.0), (6.0, 8.0)):
        body += f"X{x:.3f}Y{y:.3f}\n"
    return body + "M30\n"
