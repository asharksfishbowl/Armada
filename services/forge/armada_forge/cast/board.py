"""PCBWay carrier files for the hardened model.

The board is a 2-layer iCE40UP5K carrier. PCBWay fabricates this board. It does not
fabricate an ASIC. The model rides in the ROM image and the SPI flash bitstream.
The BOM, placement file, and viewer use the same placed parts.
"""

from __future__ import annotations

from armada_forge.cast.assembly import bom_csv as render_bom
from armada_forge.cast.assembly import bom_from_parts, cost_lines, cpl_csv as render_cpl

BOARD_W = 100.0
BOARD_H = 70.0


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


# Published device figures used by the Models-page spec panel. Planning prices are
# editable starting points for the cost calculator, not a PCBWay quote.
PART_CATALOG: dict[str, dict[str, object]] = {
    "J1": _part(
        "Power and USB",
        "USB-C receptacle. Brings in 5 V and the USB data pair.",
        "HRO",
        "TYPE-C-31-M-12",
        "USB-C",
        ["USB-C receptacle", "5 V VBUS", "CC pins use 5.1 kΩ pulldowns"],
        "USB-C receptacle",
        0.28,
    ),
    "U6": _part(
        "USB ESD",
        "Protects the USB data pair and VBUS.",
        "STMicroelectronics",
        "USBLC6-2SC6",
        "SOT-23-6",
        ["USB 2.0 ESD array", "SOT-23-6", "Protects D+, D-, and VBUS"],
        "USB ESD array",
        0.18,
    ),
    "U2": _part(
        "USB UART",
        "Bridges USB from the host to the FPGA UART.",
        "WCH",
        "CH340N",
        "SOP-8",
        ["USB to UART bridge", "SOP-8", "Needs a 100 nF supply capacitor"],
        "USB UART",
        0.45,
    ),
    "U4": _part(
        "3.3 V regulator",
        "Makes the 3.3 V rail for the FPGA I/O, flash, and UART.",
        "AMS",
        "AMS1117-3.3",
        "SOT-223",
        ["Fixed 3.3 V output", "1 A LDO", "SOT-223", "10 µF in and out"],
        "3.3V regulator",
        0.18,
    ),
    "U5": _part(
        "1.2 V regulator",
        "Makes the 1.2 V core rail for the FPGA.",
        "Torex",
        "XC6206P122MR",
        "SOT-23",
        ["Fixed 1.2 V output", "200 mA maximum", "SOT-23"],
        "1.2V regulator",
        0.22,
    ),
    "U1": _part(
        "FPGA",
        "The carrier chip. It holds the configuration and runs the cast model.",
        "Lattice",
        "ICE40UP5K-SG48I",
        "QFN-48",
        [
            "5,280 logic cells",
            "120 Kbit embedded block RAM",
            "1,024 Kbit single-port RAM",
            "8 DSP blocks",
            "Core rail is 1.2 V",
        ],
        "FPGA",
        8.5,
        "Core is 1.2V",
    ),
    "U3": _part(
        "SPI flash",
        "Stores the FPGA bitstream and the hardened weight image.",
        "Winbond",
        "W25Q16JVSSIQ",
        "SOIC-8",
        ["16 Mbit, 2 Mbyte", "SPI flash", "2.7 V to 3.6 V"],
        "SPI flash",
        0.4,
    ),
    "J2": _part(
        "Programming header",
        "Six-pin header for SPI configuration of the FPGA and flash.",
        "Samtec",
        "TSW-106-07-G-S",
        "1x6 2.54mm",
        ["1×6 header", "2.54 mm pitch", "Through-hole"],
        "Programming header",
        0.35,
        kind="THT",
    ),
    "D1": _part(
        "Power LED",
        "Lights when the 3.3 V rail is up.",
        "Lite-On",
        "LTST-C190GKT",
        "0603",
        ["Green LED", "0603", "About 2 V forward"],
        "Green LED",
        0.03,
    ),
    "R1": _part("USB CC pull-down", "Holds USB-C CC1 at 5.1 kΩ so the host supplies 5 V.", "Yageo", "RC0603FR-075K1L", "0603", ["5.1 kΩ", "1%", "0603"], "5.1k", 0.01, "USB-C CC pulldown"),
    "R2": _part("USB CC pull-down", "Holds USB-C CC2 at 5.1 kΩ so the host supplies 5 V.", "Yageo", "RC0603FR-075K1L", "0603", ["5.1 kΩ", "1%", "0603"], "5.1k", 0.01, "USB-C CC pulldown"),
    "R3": _part("Reset pull-up", "Holds the FPGA CRESET_B pin high.", "Yageo", "RC0603FR-0710KL", "0603", ["10 kΩ", "1%", "0603"], "10k", 0.01, "CRESET pull-up"),
    "R4": _part("LED resistor", "Sets the power-LED current from the 3.3 V rail.", "Yageo", "RC0603FR-071KL", "0603", ["1 kΩ", "1%", "0603"], "1k", 0.01, "LED resistor"),
    "R5": _part("Flash chip-select pull-up", "Holds the SPI flash chip-select high while the FPGA is in reset.", "Yageo", "RC0603FR-0710KL", "0603", ["10 kΩ", "1%", "0603"], "10k", 0.01, "Flash CS pull-up"),
    "C1": _part("UART bypass", "Decouples the CH340N supply.", "Yageo", "CC0603KRX7R9BB104", "0603", ["100 nF", "50 V", "X7R", "0603"], "100nF 50V", 0.01),
    "C2": _part("3.3 V input capacitor", "Input capacitor for the 3.3 V regulator.", "Samsung", "CL10A106KP8NNNC", "0603", ["10 µF", "10 V", "X5R", "0603"], "10uF 10V", 0.04),
    "C3": _part("3.3 V output capacitor", "Output capacitor for the 3.3 V regulator.", "Samsung", "CL10A106KP8NNNC", "0603", ["10 µF", "10 V", "X5R", "0603"], "10uF 10V", 0.04),
    "C4": _part("3.3 V bypass", "High-frequency bypass on the 3.3 V rail.", "Yageo", "CC0603KRX7R9BB104", "0603", ["100 nF", "50 V", "X7R", "0603"], "100nF 50V", 0.01),
    "C5": _part("1.2 V input capacitor", "Input capacitor for the 1.2 V regulator.", "Samsung", "CL10A105KB8NNNC", "0603", ["1 µF", "25 V", "X5R", "0603"], "1uF 25V", 0.02),
    "C6": _part("1.2 V output capacitor", "Output capacitor for the 1.2 V regulator.", "Samsung", "CL10A105KB8NNNC", "0603", ["1 µF", "25 V", "X5R", "0603"], "1uF 25V", 0.02),
    "C7": _part("FPGA I/O bypass", "Decouples FPGA 3.3 V I/O.", "Yageo", "CC0603KRX7R9BB104", "0603", ["100 nF", "50 V", "X7R", "0603"], "100nF 50V", 0.01),
    "C8": _part("FPGA I/O bypass", "Decouples FPGA 3.3 V I/O.", "Yageo", "CC0603KRX7R9BB104", "0603", ["100 nF", "50 V", "X7R", "0603"], "100nF 50V", 0.01),
    "C9": _part("FPGA core bypass", "Decouples the FPGA 1.2 V core.", "Yageo", "CC0603KRX7R9BB104", "0603", ["100 nF", "50 V", "X7R", "0603"], "100nF 50V", 0.01),
    "C10": _part("FPGA core bypass", "Decouples the FPGA 1.2 V core.", "Yageo", "CC0603KRX7R9BB104", "0603", ["100 nF", "50 V", "X7R", "0603"], "100nF 50V", 0.01),
    "C11": _part("FPGA core bulk", "Bulk capacitor on the FPGA 1.2 V core.", "Samsung", "CL10A105KB8NNNC", "0603", ["1 µF", "25 V", "X5R", "0603"], "1uF 25V", 0.02),
    "C12": _part("Flash bypass", "Decouples the SPI flash.", "Yageo", "CC0603KRX7R9BB104", "0603", ["100 nF", "50 V", "X7R", "0603"], "100nF 50V", 0.01),
    "C13": _part("USB bulk capacitor", "Bulk capacitor on USB VBUS.", "Samsung", "CL10A106KP8NNNC", "0603", ["10 µF", "10 V", "X5R", "0603"], "10uF 10V", 0.04),
}

# x, y, width, height in millimetres. Origin is the board lower left.
PLACEMENTS: list[tuple[str, str, float, float, float, float]] = [
    ("J1", "USB-C", 12.0, 35.0, 8.0, 7.5),
    ("U6", "ESD", 22.0, 35.0, 3.0, 1.7),
    ("U2", "CH340N", 28.0, 48.0, 4.0, 5.0),
    ("U4", "3.3 V", 28.0, 22.0, 6.5, 3.5),
    ("U5", "1.2 V", 42.0, 22.0, 3.0, 1.6),
    ("U1", "iCE40UP5K", 62.0, 35.0, 7.0, 7.0),
    ("U3", "W25Q16", 84.0, 35.0, 4.0, 5.0),
    ("J2", "Header", 48.0, 60.0, 15.2, 2.6),
    ("D1", "LED", 90.0, 58.0, 1.6, 0.8),
    ("R1", "5.1k", 16.0, 46.0, 1.6, 0.8),
    ("R2", "5.1k", 16.0, 24.0, 1.6, 0.8),
    ("R3", "10k", 52.0, 46.0, 1.6, 0.8),
    ("R4", "1k", 84.0, 58.0, 1.6, 0.8),
    ("R5", "10k", 90.0, 42.0, 1.6, 0.8),
    ("C1", "100nF", 34.0, 54.0, 1.6, 0.8),
    ("C2", "10uF", 20.0, 16.0, 1.6, 0.8),
    ("C3", "10uF", 36.0, 16.0, 1.6, 0.8),
    ("C4", "100nF", 36.0, 28.0, 1.6, 0.8),
    ("C5", "1uF", 42.0, 16.0, 1.6, 0.8),
    ("C6", "1uF", 48.0, 16.0, 1.6, 0.8),
    ("C7", "100nF", 54.0, 28.0, 1.6, 0.8),
    ("C8", "100nF", 70.0, 28.0, 1.6, 0.8),
    ("C9", "100nF", 54.0, 42.0, 1.6, 0.8),
    ("C10", "100nF", 70.0, 42.0, 1.6, 0.8),
    ("C11", "1uF", 62.0, 46.0, 1.6, 0.8),
    ("C12", "100nF", 84.0, 28.0, 1.6, 0.8),
    ("C13", "10uF", 22.0, 42.0, 1.6, 0.8),
]


def board_spec() -> dict[str, object]:
    return {
        "width_mm": BOARD_W,
        "height_mm": BOARD_H,
        "layers": 2,
        "material": "FR-4",
        "thickness_mm": 1.6,
        "copper_oz": 1,
        "finish_note": "The viewer, BOM, and placement file list the same parts. Review the Gerbers before ordering. The copper is a review route.",
    }


def bom_lines() -> list[dict[str, object]]:
    return bom_from_parts(schematic()["parts"])  # type: ignore[arg-type]


def cost_defaults() -> dict[str, object]:
    """Editable planning prices. The calculator labels these as estimates."""
    return {
        "currency": "USD",
        "note": "Planning estimate only, not a quote. Confirm the live price on PCBWay before ordering.",
        "fab_setup_usd": 5.0,
        "fab_per_board_usd": 2.4,
        "assembly_per_board_usd": 8.0,
        "lines": cost_lines(bom_lines()),
    }


def gerber_files(model_name: str) -> dict[str, str]:
    pads = _pads()
    traces = _traces()
    prefix = model_name
    return {
        f"{prefix}.GTL": _copper(pads, traces, top=True),
        f"{prefix}.GBL": _copper(pads, traces, top=False),
        f"{prefix}.GTS": _mask(pads),
        f"{prefix}.GBS": _mask([pad for pad in pads if float(pad["drill"]) > 0]),
        f"{prefix}.GTO": _silk(model_name),
        f"{prefix}.GBO": _header("BottomSilk") + "M02*\n",
        f"{prefix}.GKO": _outline(),
        f"{prefix}.TXT": _drill(pads),
    }


def schematic() -> dict[str, object]:
    """Part positions the dashboard draws. Millimetres, origin at the board's lower left."""
    return {
        "board_mm": [BOARD_W, BOARD_H],
        "parts": [_placed(ref, label, x, y, w, h) for ref, label, x, y, w, h in PLACEMENTS],
        "nets": [
            {"name": "VBUS", "points": [[12.0, 35.0], [22.0, 42.0], [28.0, 22.0], [20.0, 16.0]]},
            {"name": "USB", "points": [[12.0, 35.0], [22.0, 35.0], [28.0, 48.0]]},
            {"name": "3V3", "points": [[28.0, 22.0], [36.0, 16.0], [42.0, 22.0], [54.0, 28.0], [62.0, 35.0], [84.0, 28.0]]},
            {"name": "1V2", "points": [[42.0, 22.0], [48.0, 16.0], [62.0, 35.0], [62.0, 46.0]]},
            {"name": "SPI", "points": [[62.0, 35.0], [84.0, 35.0], [48.0, 60.0]]},
            {"name": "UART", "points": [[28.0, 48.0], [62.0, 36.0]]},
            {"name": "LED", "points": [[84.0, 58.0], [90.0, 58.0]]},
        ],
    }


def bom_csv() -> str:
    return render_bom(bom_lines())


def cpl_csv() -> str:
    return render_cpl(schematic()["parts"])  # type: ignore[arg-type]


def _placed(ref: str, label: str, x: float, y: float, w: float, h: float) -> dict[str, object]:
    return {"ref": ref, "label": label, "x": x, "y": y, "w": w, "h": h, **PART_CATALOG[ref]}


def _pads() -> list[dict[str, float | str]]:
    pads: list[dict[str, float | str]] = []
    pads.append({"ref": "U1", "x": 62.0, "y": 35.0, "w": 5.6, "h": 5.6, "drill": 0.0})
    for i in range(12):
        pads.append({"ref": "U1", "x": 58.4, "y": 32.25 + i * 0.5, "w": 0.85, "h": 0.25, "drill": 0.0})
        pads.append({"ref": "U1", "x": 65.6, "y": 32.25 + i * 0.5, "w": 0.85, "h": 0.25, "drill": 0.0})
        pads.append({"ref": "U1", "x": 59.25 + i * 0.5, "y": 31.4, "w": 0.25, "h": 0.85, "drill": 0.0})
        pads.append({"ref": "U1", "x": 59.25 + i * 0.5, "y": 38.6, "w": 0.25, "h": 0.85, "drill": 0.0})
    for ref, _label, x, y, w, h in PLACEMENTS:
        if ref == "U1":
            continue
        if ref == "J2":
            for index in range(6):
                pads.append({"ref": ref, "x": x - 6.35 + index * 2.54, "y": y, "w": 1.7, "h": 1.7, "drill": 1.0})
            continue
        pads.append({"ref": ref, "x": x, "y": y, "w": w, "h": h, "drill": 0.0})
    for x, y in [(4.0, 4.0), (96.0, 4.0), (4.0, 66.0), (96.0, 66.0)]:
        pads.append({"ref": "MH", "x": x, "y": y, "w": 3.2, "h": 3.2, "drill": 3.2})
    return pads


def _traces() -> list[tuple[float, float, float, float, bool]]:
    # top=True traces. A review route that reaches each placed part.
    traces: list[tuple[float, float, float, float, bool]] = [
        (12.0, 35.0, 22.0, 35.0, True),
        (22.0, 35.0, 28.0, 48.0, True),
        (22.0, 42.0, 12.0, 35.0, True),
        (28.0, 35.0, 28.0, 48.0, True),
        (28.0, 22.0, 42.0, 22.0, True),
        (42.0, 22.0, 50.0, 28.0, True),
        (50.0, 28.0, 58.4, 33.0, True),
        (65.6, 35.0, 84.0, 35.0, True),
        (62.0, 35.0, 48.0, 60.0, True),
        (28.0, 48.0, 58.4, 36.0, False),
        (16.0, 46.0, 12.0, 38.0, True),
        (16.0, 24.0, 12.0, 32.0, True),
        (52.0, 46.0, 58.4, 38.0, True),
        (84.0, 58.0, 90.0, 58.0, True),
        (90.0, 42.0, 84.0, 35.0, True),
        (70.0, 28.0, 84.0, 58.0, True),
        (34.0, 54.0, 28.0, 48.0, True),
        (20.0, 16.0, 28.0, 22.0, True),
        (36.0, 16.0, 28.0, 22.0, True),
        (36.0, 28.0, 28.0, 22.0, True),
        (42.0, 16.0, 42.0, 22.0, True),
        (48.0, 16.0, 42.0, 22.0, True),
        (54.0, 28.0, 62.0, 35.0, True),
        (70.0, 28.0, 62.0, 35.0, True),
        (54.0, 42.0, 62.0, 35.0, True),
        (70.0, 42.0, 62.0, 35.0, True),
        (62.0, 46.0, 62.0, 35.0, True),
        (84.0, 28.0, 84.0, 35.0, True),
    ]
    return traces


def _header(name: str) -> str:
    return f"G04 {name}*\n%FSLAX46Y46*%\n%MOMM*%\n%LPD*%\n"


def _xy(x: float, y: float) -> str:
    return f"X{int(round(x * 1_000_000)):010d}Y{int(round(y * 1_000_000)):010d}"


def _sizes(pads: list[dict[str, float | str]], grow: float = 0.0) -> list[tuple[float, float]]:
    sizes: list[tuple[float, float]] = []
    for pad in pads:
        size = (round(float(pad["w"]) + grow, 3), round(float(pad["h"]) + grow, 3))
        if size not in sizes:
            sizes.append(size)
    return sizes


def _copper(pads: list[dict[str, float | str]], traces: list[tuple[float, float, float, float, bool]], top: bool) -> str:
    sizes = _sizes(pads)
    body = _header("TopCopper" if top else "BottomCopper")
    body += "%ADD10C,0.25000*%\n"
    for index, (width, height) in enumerate(sizes, start=11):
        body += f"%ADD{index}R,{width:.4f}X{height:.4f}*%\n"
    for pad in pads:
        size = (round(float(pad["w"]), 3), round(float(pad["h"]), 3))
        body += f"D{11 + sizes.index(size)}*\n{_xy(float(pad['x']), float(pad['y']))}D03*\n"
    for x1, y1, x2, y2, on_top in traces:
        if on_top != top:
            continue
        body += f"D10*\n{_xy(x1, y1)}D02*\n{_xy(x2, y2)}D01*\n"
    return body + "M02*\n"


def _mask(pads: list[dict[str, float | str]]) -> str:
    sizes = _sizes(pads, 0.1)
    body = _header("Mask")
    for index, (width, height) in enumerate(sizes, start=11):
        body += f"%ADD{index}R,{width:.4f}X{height:.4f}*%\n"
    for pad in pads:
        size = (round(float(pad["w"]) + 0.1, 3), round(float(pad["h"]) + 0.1, 3))
        body += f"D{11 + sizes.index(size)}*\n{_xy(float(pad['x']), float(pad['y']))}D03*\n"
    return body + "M02*\n"


def _silk(model_name: str) -> str:
    body = _header("TopSilk") + "%ADD10C,0.15000*%\nD10*\n"
    body += f"{_xy(8.0, 64.0)}D02*\n{_xy(40.0, 64.0)}D01*\n"
    body += f"G04 {model_name}*\n"
    for ref, _label, x, y, _w, _h in PLACEMENTS:
        body += f"G04 {ref} at {x:.1f},{y:.1f}*\n"
    return body + "M02*\n"


def _outline() -> str:
    body = _header("Outline") + "%ADD10C,0.10000*%\nD10*\n"
    points = [(0.0, 0.0), (BOARD_W, 0.0), (BOARD_W, BOARD_H), (0.0, BOARD_H), (0.0, 0.0)]
    body += f"{_xy(*points[0])}D02*\n"
    for point in points[1:]:
        body += f"{_xy(*point)}D01*\n"
    return body + "M02*\n"


def _drill(pads: list[dict[str, float | str]]) -> str:
    body = "M48\nMETRIC,TZ\nT1C3.200\nT2C1.000\n%\n"
    holes = {"3.2": "T1", "1.0": "T2"}
    current = ""
    for pad in pads:
        drill = float(pad["drill"])
        if drill <= 0:
            continue
        tool = holes[f"{drill:.1f}"]
        if tool != current:
            body += f"{tool}\n"
            current = tool
        body += f"X{float(pad['x']):.3f}Y{float(pad['y']):.3f}\n"
    return body + "M30\n"
