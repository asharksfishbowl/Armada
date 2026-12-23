"""The optional Geometric Reasoner demo. No test here reaches the network."""

from __future__ import annotations

import hashlib
from pathlib import Path

import pytest
from fastapi import HTTPException

from armada_forge.demos import reasoner as demo, routes


@pytest.fixture
def instance(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> demo.Reasoner:
    monkeypatch.setenv("ARMADA_DEMOS_ROOT", str(tmp_path / "demos"))
    fresh = demo.Reasoner()
    monkeypatch.setattr(routes, "reasoner", fresh)
    return fresh


def _remote(tmp_path: Path, name: str, content: bytes, sha256: str | None = None) -> demo.RemoteFile:
    source = tmp_path / f"source-{name}"
    source.write_bytes(content)
    return demo.RemoteFile(name, source.as_uri(), sha256 or hashlib.sha256(content).hexdigest(), len(content))


def test_nothing_is_downloaded_without_accepting_the_terms(instance: demo.Reasoner) -> None:
    with pytest.raises(HTTPException) as caught:
        routes.download_reasoner(routes.DownloadRequest())
    assert caught.value.status_code == 400
    assert routes.reasoner_status()["state"] == "not_downloaded"


def test_download_then_remove(instance: demo.Reasoner, tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(demo, "FILES", (_remote(tmp_path, "a", b"one"), _remote(tmp_path, "b", b"two")))
    instance._download()
    assert instance.status()["state"] == "ready"
    instance.remove()
    assert instance.status()["state"] == "not_downloaded"
    assert list(demo.demos_root().iterdir()) == []


def test_a_file_with_the_wrong_checksum_is_discarded(
    instance: demo.Reasoner, tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(demo, "FILES", (_remote(tmp_path, "a", b"tampered", "0" * 64),))
    instance._download()
    status = instance.status()
    assert status["state"] == "failed"
    assert "checksum" in status["error"]
    assert list(demo.demos_root().iterdir()) == []


@pytest.mark.parametrize("question", ["Hello, who are you?", "Is it true or false that Sam is a cook?", "True or false:"])
def test_anything_but_a_puzzle_is_refused(instance: demo.Reasoner, question: str) -> None:
    with pytest.raises(HTTPException) as caught:
        routes.ask_reasoner(routes.AskRequest(question=question))
    assert caught.value.status_code == 400


def test_a_puzzle_before_the_download_says_so(instance: demo.Reasoner) -> None:
    with pytest.raises(HTTPException) as caught:
        routes.ask_reasoner(routes.AskRequest(question="All cooks are pilots. True or false: a cook is a pilot."))
    assert caught.value.status_code == 409


def test_a_running_download_cannot_be_started_twice_or_removed(instance: demo.Reasoner) -> None:
    instance._downloading = True
    for call in (instance.start_download, instance.remove):
        with pytest.raises(demo.Busy):
            call()


def test_downloads_are_pinned_and_contain_no_code() -> None:
    for item in demo.FILES:
        assert item.name.endswith((".safetensors", ".json"))
        assert len(item.sha256) == 64
        assert "/main/" not in item.url and "/latest/" not in item.url


def test_the_demo_is_not_a_base_model(config_dir: Path) -> None:
    assert "sophontic" not in (config_dir / "base-models.yaml").read_text().lower()
