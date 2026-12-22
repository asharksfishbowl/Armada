"""The forge install must keep the CPU torch wheel.

peft and trl accept any newer accelerate. accelerate 1.16.0 requires torch>=2.6.0, and an
unpinned `pip install -r requirements.txt` then replaces torch 2.5.1+cpu with the current
CUDA build. CI failed while that CUDA download was in progress: a truncated
nvidia-cusparse wheel did not match the hash PyPI published for it.

These assertions read the pin itself. A passing import of whatever torch happens to be
installed would not catch the requirements file drifting back to an unpinned resolve.
"""

from __future__ import annotations

from pathlib import Path

FORGE = Path(__file__).resolve().parents[1]


def _requirement_lines(name: str) -> list[str]:
    text = (FORGE / name).read_text()
    return [
        line.strip()
        for line in text.splitlines()
        if line.strip() and not line.lstrip().startswith("#")
    ]


def test_requirements_pin_the_cpu_torch_wheel() -> None:
    lines = _requirement_lines("requirements.txt")
    assert "torch==2.5.1+cpu" in lines
    assert "accelerate==1.15.0" in lines
    assert "huggingface-hub==0.36.2" in lines
    # 4.48 cannot load Qwen3, which is the only model a CPU smoke run can train.
    assert "transformers==4.51.3" in lines


def test_dockerfile_installs_requirements_from_the_cpu_index() -> None:
    dockerfile = (FORGE / "Dockerfile").read_text()
    assert "--extra-index-url https://download.pytorch.org/whl/cpu" in dockerfile
    assert "torch.version.cuda is None" in dockerfile
