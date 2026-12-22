"""PCBWay carrier files for the hardened model.

The board is a 2-layer iCE40UP5K carrier. PCBWay fabricates this board. It does not
fabricate an ASIC. The model rides in the ROM image and the SPI flash bitstream.
"""

from __future__ import annotations

BOARD_W = 100.0
BOARD_H = 70.0

# Published device figures used by the Models-page spec panel. Planning prices are
# editable starting points for the cost calculator, not a PCBWay quote.
PART_CATALOG: dict[str, dict[str, object]] = {
    "J1": {
        "role": "Power and USB",
        "function": "USB-C receptacle. Brings in 5 V and the USB data pair.",
        "manufacturer": "HRO",
        "mpn": "TYPE-C-31-M-12",
        "package": "USB-C",
        "specs": ["USB-C receptacle", "5 V VBUS", "CC pins use 5.1 kΩ pulldowns"],
    },
    "U2": {
        "role": "USB UART",
        "function": "Bridges USB from the host to the FPGA UART.",
        "manufacturer": "WCH",
        "mpn": "CH340N",
        "package": "SOP-8",
        "specs": ["USB to UART bridge", "SOP-8"],
    },
    "U4": {
        "role": "3.3 V regulator",
        "function": "Makes the 3.3 V rail for the FPGA I/O, flash, and UART.",
        "manufacturer": "AMS",
        "mpn": "AMS1117-3.3",
        "package": "SOT-223",
        "specs": ["Fixed 3.3 V output", "1 A LDO", "SOT-223"],
    },
    "U5": {
        "role": "1.2 V regulator",
        "function": "Makes the 1.2 V core rail for the FPGA.",
        "manufacturer": "Torex",
        "mpn": "XC6206P122MR",
        "package": "SOT-23",
        "specs": ["Fixed 1.2 V output", "200 mA maximum", "SOT-23"],
    },
    "U1": {
        "role": "FPGA",
        "function": "The carrier chip. It holds the configuration and runs the cast model.",
        "manufacturer": "Lattice",
        "mpn": "ICE40UP5K-SG48I",
        "package": "QFN-48",
        "specs": [
            "5,280 logic cells",
            "120 Kbit embedded block RAM",
            "1,024 Kbit single-port RAM",
            "8 DSP blocks",
            "Core rail is 1.2 V",
        ],
    },
    "U3": {
        "role": "SPI flash",
        "function": "Stores the FPGA bitstream and the hardened weight image.",
        "manufacturer": "Winbond",
        "mpn": "W25Q16JVSSIQ",
        "package": "SOIC-8",
        "specs": ["16 Mbit, 2 Mbyte", "SPI flash", "2.7 V to 3.6 V"],
    },
}


def board_spec() -> dict[str, object]:
    return {
        "width_mm": BOARD_W,
        "height_mm": BOARD_H,
        "layers": 2,
        "material": "FR-4",
        "thickness_mm": 1.6,
        "copper_oz": 1,
        "finish_note": "Review the Gerbers in the PCBWay viewer before ordering.",
    }


def cost_defaults() -> dict[str, object]:
    """Editable planning prices. The calculator labels these as estimates."""
    return {
        "currency": "USD",
        "note": "Planning estimate only, not a quote. Confirm the live price on PCBWay before ordering.",
        "fab_setup_usd": 5.0,
        "fab_per_board_usd": 2.4,
        "assembly_per_board_usd": 8.0,
        "lines": [
            {"id": "U1", "label": "U1 iCE40UP5K", "quantity": 1, "unit_usd": 8.5},
            {"id": "U2", "label": "U2 CH340N", "quantity": 1, "unit_usd": 0.45},
            {"id": "U3", "label": "U3 W25Q16", "quantity": 1, "unit_usd": 0.4},
            {"id": "U4", "label": "U4 AMS1117-3.3", "quantity": 1, "unit_usd": 0.18},
            {"id": "U5", "label": "U5 XC6206-1.2", "quantity": 1, "unit_usd": 0.22},
            {"id": "J1", "label": "J1 USB-C", "quantity": 1, "unit_usd": 0.28},
            {"id": "passives", "label": "Capacitors and resistors", "quantity": 5, "unit_usd": 0.02},
        ],
    }


def gerber_files(model_name: str) -> dict[str, str]:
    pads = _pads()
    traces = _traces()
    prefix = model_name
    return {
        f"{prefix}.GTL": _copper(pads, traces, top=True),
        f"{prefix}.GBL": _copper(pads, traces, top=False),
        f"{prefix}.GTS": _mask(pads),
        f"{prefix}.GBS": _mask([pad for pad in pads if pad["drill"] > 0]),
        f"{prefix}.GTO": _silk(model_name),
        f"{prefix}.GBO": _header("BottomSilk") + "M02*\n",
        f"{prefix}.GKO": _outline(),
        f"{prefix}.TXT": _drill(pads),
    }


def schematic() -> dict[str, object]:
    """Part positions the dashboard draws. Millimetres, origin at the board's lower left."""
    return {
        "board_mm": [BOARD_W, BOARD_H],
        "parts": [
            _part("J1", "USB-C", 12.0, 35.0, 8.0, 7.5),
            _part("U2", "CH340N", 28.0, 48.0, 4.0, 5.0),
            _part("U4", "3.3 V", 28.0, 22.0, 6.5, 3.5),
            _part("U5", "1.2 V", 42.0, 22.0, 3.0, 1.6),
            _part("U1", "iCE40UP5K", 62.0, 35.0, 7.0, 7.0),
            _part("U3", "W25Q16", 84.0, 35.0, 4.0, 5.0),
        ],
        "nets": [
            {"name": "VBUS", "points": [[12.0, 35.0], [28.0, 35.0], [28.0, 22.0]]},
            {"name": "3V3", "points": [[28.0, 22.0], [42.0, 22.0], [50.0, 28.0], [62.0, 35.0]]},
            {"name": "SPI", "points": [[62.0, 35.0], [84.0, 35.0]]},
            {"name": "UART", "points": [[28.0, 48.0], [62.0, 36.0]]},
        ],
    }


def bom_csv() -> str:
    rows = [
        "Item #,Designator,Qty,Manufacturer,Mfg Part #,Description / Value,Package/Footprint,Type,Your Instructions / Notes",
        "1,C1 C2 C3,3,Yageo,CC0603KRX7R9BB104,100nF 50V,0603,SMD,",
        "2,J1,1,HRO,TYPE-C-31-M-12,USB-C receptacle,USB-C,SMD,",
        "3,R1 R2,2,Yageo,RC0603FR-075K1L,5.1k,0603,SMD,USB-C CC pulldown",
        "4,U1,1,Lattice,ICE40UP5K-SG48I,FPGA,QFN-48,SMD,Core is 1.2V",
        "5,U2,1,WCH,CH340N,USB UART,SOP-8,SMD,",
        "6,U3,1,Winbond,W25Q16JVSSIQ,SPI flash,SOIC-8,SMD,",
        "7,U4,1,AMS,AMS1117-3.3,3.3V regulator,SOT-223,SMD,",
        "8,U5,1,Torex,XC6206P122MR,1.2V regulator,SOT-23,SMD,",
    ]
    return "\n".join(rows) + "\n"


def cpl_csv() -> str:
    rows = [
        "Designator,Footprint,Mid X,Mid Y,TB,Rotation,Comment",
        "J1,USB-C,12.000,35.000,T,90.0,USB-C",
        "U2,SOP-8,28.000,48.000,T,0.0,CH340N",
        "U4,SOT-223,28.000,22.000,T,0.0,AMS1117-3.3",
        "U5,SOT-23,42.000,22.000,T,0.0,XC6206P122",
        "U1,QFN-48,62.000,35.000,T,0.0,ICE40UP5K",
        "U3,SOIC-8,84.000,35.000,T,0.0,W25Q16",
    ]
    return "\n".join(rows) + "\n"


def _part(ref: str, label: str, x: float, y: float, w: float, h: float) -> dict[str, object]:
    catalog = PART_CATALOG[ref]
    return {"ref": ref, "label": label, "x": x, "y": y, "w": w, "h": h, **catalog}


def _pads() -> list[dict[str, float | str]]:
    pads: list[dict[str, float | str]] = []
    # FPGA body and a ring of power/signal pads. Coordinates are millimetres, origin lower left.
    pads.append({"ref": "U1", "x": 62.0, "y": 35.0, "w": 5.6, "h": 5.6, "drill": 0.0})
    for i in range(12):
        pads.append({"ref": "U1", "x": 58.4, "y": 32.25 + i * 0.5, "w": 0.85, "h": 0.25, "drill": 0.0})
        pads.append({"ref": "U1", "x": 65.6, "y": 32.25 + i * 0.5, "w": 0.85, "h": 0.25, "drill": 0.0})
        pads.append({"ref": "U1", "x": 59.25 + i * 0.5, "y": 31.4, "w": 0.25, "h": 0.85, "drill": 0.0})
        pads.append({"ref": "U1", "x": 59.25 + i * 0.5, "y": 38.6, "w": 0.25, "h": 0.85, "drill": 0.0})
    for ref, x, y, w, h in [
        ("U2", 28.0, 48.0, 4.0, 5.0),
        ("U3", 84.0, 35.0, 4.0, 5.0),
        ("U4", 28.0, 22.0, 6.5, 3.5),
        ("U5", 42.0, 22.0, 3.0, 1.6),
        ("J1", 8.0, 35.0, 8.0, 7.5),
        ("C1", 36.0, 28.0, 1.6, 0.8),
        ("C2", 50.0, 28.0, 1.6, 0.8),
        ("C3", 74.0, 28.0, 1.6, 0.8),
        ("R1", 16.0, 46.0, 1.6, 0.8),
        ("R2", 16.0, 24.0, 1.6, 0.8),
    ]:
        pads.append({"ref": ref, "x": x, "y": y, "w": w, "h": h, "drill": 0.0})
    for x, y in [(4.0, 4.0), (96.0, 4.0), (4.0, 66.0), (96.0, 66.0)]:
        pads.append({"ref": "MH", "x": x, "y": y, "w": 3.2, "h": 3.2, "drill": 3.2})
    return pads


def _traces() -> list[tuple[float, float, float, float, bool]]:
    # top=True traces. A small connected power and signal skeleton the operator can review.
    return [
        (12.0, 35.0, 28.0, 35.0, True),
        (28.0, 35.0, 28.0, 48.0, True),
        (28.0, 22.0, 42.0, 22.0, True),
        (42.0, 22.0, 50.0, 28.0, True),
        (50.0, 28.0, 58.4, 33.0, True),
        (65.6, 35.0, 84.0, 35.0, True),
        (28.0, 48.0, 58.4, 36.0, False),
        (16.0, 46.0, 12.0, 38.0, True),
        (16.0, 24.0, 12.0, 32.0, True),
    ]


def _header(name: str) -> str:
    return f"G04 {name}*\n%FSLAX46Y46*%\n%MOMM*%\n%LPD*%\n"


def _xy(x: float, y: float) -> str:
    return f"X{int(round(x * 1_000_000)):010d}Y{int(round(y * 1_000_000)):010d}"


def _copper(pads: list[dict[str, float | str]], traces: list[tuple[float, float, float, float, bool]], top: bool) -> str:
    body = _header("TopCopper" if top else "BottomCopper")
    body += "%ADD10C,0.25000*%\n%ADD11R,1.6000X0.8000*%\n"
    for pad in pads:
        body += f"D11*\n{_xy(float(pad['x']), float(pad['y']))}D03*\n"
    for x1, y1, x2, y2, on_top in traces:
        if on_top != top:
            continue
        body += f"D10*\n{_xy(x1, y1)}D02*\n{_xy(x2, y2)}D01*\n"
    return body + "M02*\n"


def _mask(pads: list[dict[str, float | str]]) -> str:
    body = _header("Mask") + "%ADD11R,1.7000X0.9000*%\n"
    for pad in pads:
        body += f"D11*\n{_xy(float(pad['x']), float(pad['y']))}D03*\n"
    return body + "M02*\n"


def _silk(model_name: str) -> str:
    body = _header("TopSilk") + "%ADD10C,0.15000*%\nD10*\n"
    body += f"{_xy(8.0, 64.0)}D02*\n{_xy(40.0, 64.0)}D01*\n"
    body += f"G04 {model_name}*\n"
    return body + "M02*\n"


def _outline() -> str:
    body = _header("Outline") + "%ADD10C,0.10000*%\nD10*\n"
    points = [(0.0, 0.0), (BOARD_W, 0.0), (BOARD_W, BOARD_H), (0.0, BOARD_H), (0.0, 0.0)]
    body += f"{_xy(*points[0])}D02*\n"
    for point in points[1:]:
        body += f"{_xy(*point)}D01*\n"
    return body + "M02*\n"


def _drill(pads: list[dict[str, float | str]]) -> str:
    body = "M48\nMETRIC,TZ\nT1C3.200\n%\nT1\n"
    for pad in pads:
        if float(pad["drill"]) > 0:
            body += f"X{float(pad['x']):.3f}Y{float(pad['y']):.3f}\n"
    return body + "M30\n"
