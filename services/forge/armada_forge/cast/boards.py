"""Board types a cast can be packaged for."""

from __future__ import annotations

from typing import Any

from armada_forge.cast import board as usb
from armada_forge.cast import pcie

USB_CARRIER = "usb-carrier"
PCIE_CARD = "pcie-card"
DEFAULT_BOARD = USB_CARRIER


def known_board(board_type: str) -> bool:
    return board_type in (USB_CARRIER, PCIE_CARD)


def list_boards() -> list[dict[str, Any]]:
    return [
        {
            "board_type": USB_CARRIER,
            "name": "USB carrier",
            "summary": "100 × 70 mm USB-C carrier. The iCE40UP5K runs the cast model. This board has no PCIe edge.",
        },
        {
            "board_type": PCIE_CARD,
            "name": "PCIe card",
            "summary": "Low-profile PCIe x1 card. The XC7A35T is the PCIe endpoint. The package does not include a PCIe bitstream.",
        },
    ]


def board_spec(board_type: str) -> dict[str, Any]:
    if board_type == PCIE_CARD:
        return pcie.board_spec()
    spec = dict(usb.board_spec())
    spec.update(
        {
            "board_type": USB_CARRIER,
            "name": "USB carrier",
            "form_factor": "100 × 70 mm carrier",
            "connector": "USB-C",
        }
    )
    return spec


def schematic(board_type: str) -> dict[str, Any]:
    return pcie.schematic() if board_type == PCIE_CARD else usb.schematic()


def bom_lines(board_type: str) -> list[dict[str, Any]]:
    return pcie.bom_lines() if board_type == PCIE_CARD else usb.bom_lines()


def cost_defaults(board_type: str) -> dict[str, Any]:
    return pcie.cost_defaults() if board_type == PCIE_CARD else usb.cost_defaults()


def gerber_files(board_type: str, model_name: str) -> dict[str, str]:
    if board_type == PCIE_CARD:
        return pcie.gerber_files(model_name)
    return usb.gerber_files(model_name)


def bom_csv(board_type: str) -> str:
    return pcie.bom_csv() if board_type == PCIE_CARD else usb.bom_csv()


def cpl_csv(board_type: str) -> str:
    return pcie.cpl_csv() if board_type == PCIE_CARD else usb.cpl_csv()


def performance_parts(board_type: str) -> dict[str, Any]:
    if board_type == PCIE_CARD:
        return pcie.performance_parts()
    flash_bits = 16 * 1024 * 1024
    return {
        "flash_bits": flash_bits,
        "flash_bytes": flash_bits // 8,
        "fpga_logic_cells": 5280,
        "fpga_ebr_kbits": 120,
        "fpga_spram_kbits": 1024,
        "note": "These figures describe the board-scale character model and the carrier parts. They are not BaseModel throughput.",
    }


def limitation(board_type: str) -> str:
    if board_type == PCIE_CARD:
        return (
            "This cast is a board-scale character model trained from the Corpus text. "
            "The PCIe card carries that model on an XC7A35T. "
            "The BaseModel and any LoRA Adapter are not hardwired. "
            "PCBWay builds the card and does not fabricate a custom ASIC. "
            "The package does not include a PCIe bitstream."
        )
    return (
        "This cast is a board-scale character model trained from the Corpus text. "
        "The BaseModel and any LoRA Adapter are not hardwired: they do not fit the carrier ROM. "
        "PCBWay builds the carrier board and does not fabricate a custom ASIC."
    )


def order_lines(board_type: str) -> list[str]:
    if board_type == PCIE_CARD:
        return pcie.order_lines()
    return [
        "Board: USB-C carrier.",
        "Layers: 2. Material: FR-4. Thickness: 1.6 mm. Copper: 1 oz.",
        "Connector: USB-C. This board has no PCIe edge.",
        "The BOM and placement file list every assembled part on the viewer.",
        "The copper is a review route.",
    ]
