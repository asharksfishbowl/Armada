"""A pulled base model has to be registered under the binding tag the daemon sends."""

from __future__ import annotations

import pytest

from armada_forge.registry import materialize, models


class FakeClient:
    def __init__(self, served: set[str] | None) -> None:
        self.served = served
        self.registered: list[tuple[str, str, int]] = []

    def list_served(self) -> set[str] | None:
        return self.served

    def register_base(self, tag: str, serving_ref: str, context_window: int) -> None:
        self.registered.append((tag, serving_ref, context_window))
        if self.served is not None:
            self.served.add(tag)


ENTRIES = models.shortlist([
    {"id": "qwen3-0.6b", "backend": "ollama", "serving_ref": "qwen3:0.6b",
     "context_window": 32768, "tool_format": "hermes", "min_ram_gb": 2,
     "min_disk_gb": 2, "smoke_test": True},
    {"id": "qwen3-4b-instruct", "backend": "ollama", "serving_ref": "qwen3:4b-instruct",
     "context_window": 32768, "tool_format": "hermes", "min_ram_gb": 10,
     "min_disk_gb": 5, "smoke_test": False},
])


def test_a_pulled_library_tag_is_registered_under_the_binding_tag() -> None:
    client = FakeClient({"qwen3:0.6b"})

    materialize.register_present_bases(ENTRIES, client)

    assert client.registered == [("armada/qwen3-0.6b-base", "qwen3:0.6b", 32768)]


def test_an_unpulled_model_is_not_registered() -> None:
    client = FakeClient(set())

    materialize.register_present_bases(ENTRIES, client)

    assert client.registered == []


def test_an_unreachable_server_registers_nothing() -> None:
    client = FakeClient(None)

    materialize.register_present_bases(ENTRIES, client)

    assert client.registered == []


def test_list_served_reports_a_copied_name_without_latest(monkeypatch: pytest.MonkeyPatch) -> None:
    """Ollama stores a created name as `tag:latest`. The daemon sends the tag alone."""
    import json
    import urllib.request

    class Response:
        def read(self) -> bytes:
            return json.dumps({"models": [{"name": "armada/qwen3-0.6b-base:latest"}]}).encode()

        def __enter__(self) -> "Response":
            return self

        def __exit__(self, *args: object) -> None:
            return None

    monkeypatch.setattr(urllib.request, "urlopen", lambda *args, **kwargs: Response())

    served = materialize.ModelServerClient("http://armada-models:11434").list_served()

    assert served is not None
    assert "armada/qwen3-0.6b-base" in served
    assert "armada/qwen3-0.6b-base:latest" in served
