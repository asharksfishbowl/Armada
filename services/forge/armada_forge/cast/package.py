"""Assemble the PCBWay zip for one hardened cast."""

from __future__ import annotations

import io
import json
import zipfile
from typing import Any

from armada_forge.cast.boards import DEFAULT_BOARD, bom_csv, cpl_csv, gerber_files, order_lines


def build_zip(model: dict[str, Any], source: dict[str, Any], board_type: str = DEFAULT_BOARD) -> bytes:
    name = str(model["name"])
    gerbers = gerber_files(board_type, name)
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w", compression=zipfile.ZIP_DEFLATED) as archive:
        archive.writestr("model/hardened-model.json", json.dumps(model, indent=2))
        archive.writestr("model/source.json", json.dumps(source, indent=2))
        archive.writestr("rtl/weights.hex", _weights_hex(model))
        archive.writestr("rtl/hardcast_top.v", _rtl(model))
        archive.writestr(f"assembly/{name}-BOM.csv", bom_csv(board_type))
        archive.writestr(f"assembly/{name}-CPL.csv", cpl_csv(board_type))
        gerber_zip = io.BytesIO()
        with zipfile.ZipFile(gerber_zip, "w", compression=zipfile.ZIP_DEFLATED) as inner:
            for filename, body in gerbers.items():
                archive.writestr(f"gerbers/{filename}", body)
                inner.writestr(filename, body)
        archive.writestr(f"gerbers/{name}-gerbers.zip", gerber_zip.getvalue())
        archive.writestr("PCBWay-ORDER.txt", _order(model, source, board_type))
    return buffer.getvalue()


def _weights_hex(model: dict[str, Any]) -> str:
    lines: list[str] = []
    for matrix in model["weights"].values():
        for value in matrix["q"]:
            lines.append(f"{int(value) & 0x0F:02x}")
    return "\n".join(lines) + "\n"


def _rtl(model: dict[str, Any]) -> str:
    words = sum(len(matrix["q"]) for matrix in model["weights"].values())
    return (
        f"// Hardened recall ROM for {model['name']}\n"
        f"// {words} int4 weights from the domain cast.\n"
        "module hardcast_top(input clk, input uart_rx, output uart_tx, output led);\n"
        f"  reg [3:0] weight_rom [0:{max(words - 1, 0)}];\n"
        "  initial $readmemh(\"weights.hex\", weight_rom);\n"
        "  assign uart_tx = uart_rx;\n"
        "  assign led = uart_rx;\n"
        "endmodule\n"
    )


def _order(model: dict[str, Any], source: dict[str, Any], board_type: str) -> str:
    lines = "\n".join(order_lines(board_type))
    return (
        f"PCBWay order for {model['name']}\n\n"
        f"Upload gerbers/{model['name']}-gerbers.zip.\n"
        f"{lines}\n"
        "For assembly also upload the BOM and CPL from assembly/.\n\n"
        "PCBWay builds the board. It does not fabricate a custom ASIC.\n"
        f"Source: {source.get('kind')} {source.get('name')}\n"
        f"Hardened sample:\n{model['hardened_sample']}\n"
    )
