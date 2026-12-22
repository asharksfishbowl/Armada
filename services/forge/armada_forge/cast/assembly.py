"""BOM and placement tables built from the same parts the viewer draws."""

from __future__ import annotations

import re
from typing import Any


def ref_key(ref: str) -> tuple[str, int]:
    match = re.match(r"([A-Za-z]+)(\d+)", ref)
    if match is None:
        return (ref, 0)
    return (match.group(1).upper(), int(match.group(2)))


def bom_from_parts(parts: list[dict[str, Any]], extras: list[dict[str, Any]] | None = None) -> list[dict[str, Any]]:
    """One BOM line per manufacturer part number, plus mechanical lines that are not placed."""
    groups: dict[tuple[str, str], list[dict[str, Any]]] = {}
    for part in parts:
        key = (str(part["manufacturer"]), str(part["mpn"]))
        groups.setdefault(key, []).append(part)
    lines: list[dict[str, Any]] = []
    for members in groups.values():
        ordered = sorted(members, key=lambda part: ref_key(str(part["ref"])))
        first = ordered[0]
        notes = []
        for part in ordered:
            note = str(part.get("notes") or "")
            if note and note not in notes:
                notes.append(note)
        lines.append(
            {
                "designators": " ".join(str(part["ref"]) for part in ordered),
                "quantity": len(ordered),
                "manufacturer": first["manufacturer"],
                "mpn": first["mpn"],
                "description": first.get("description") or first.get("label") or first["mpn"],
                "package": first["package"],
                "kind": first.get("kind", "SMD"),
                "notes": "; ".join(notes),
                "unit_usd": float(first["unit_usd"]),
            }
        )
    lines.extend(extras or [])
    lines.sort(key=lambda line: ref_key(str(line["designators"]).split()[0]))
    return lines


def _cell(value: object) -> str:
    text = str(value)
    if any(char in text for char in ',"\n'):
        return '"' + text.replace('"', '""') + '"'
    return text


def bom_csv(lines: list[dict[str, Any]]) -> str:
    rows = [
        "Item #,Designator,Qty,Manufacturer,Mfg Part #,Description / Value,Package/Footprint,Type,Your Instructions / Notes",
    ]
    for index, line in enumerate(lines, start=1):
        rows.append(
            ",".join(
                [
                    str(index),
                    _cell(line["designators"]),
                    str(line["quantity"]),
                    _cell(line["manufacturer"]),
                    _cell(line["mpn"]),
                    _cell(line["description"]),
                    _cell(line["package"]),
                    _cell(line["kind"]),
                    _cell(line.get("notes", "")),
                ]
            )
        )
    return "\n".join(rows) + "\n"


def cpl_csv(parts: list[dict[str, Any]]) -> str:
    rows = ["Designator,Footprint,Mid X,Mid Y,TB,Rotation,Comment"]
    for part in parts:
        if part.get("assemble") is False:
            continue
        rows.append(
            f"{part['ref']},{part['package']},{float(part['x']):.3f},{float(part['y']):.3f},T,0.0,{part['mpn']}"
        )
    return "\n".join(rows) + "\n"


def cost_lines(lines: list[dict[str, Any]]) -> list[dict[str, Any]]:
    return [
        {
            "id": str(line["designators"]).split()[0],
            "label": f"{line['designators']} {line['description']}",
            "quantity": int(line["quantity"]),
            "unit_usd": float(line["unit_usd"]),
        }
        for line in lines
        if line.get("kind") != "PCB"
    ]
