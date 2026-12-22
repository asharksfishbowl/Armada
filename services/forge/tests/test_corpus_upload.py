"""Browser upload writes under the upload root and registers an upload Source."""

from __future__ import annotations

from pathlib import Path
from typing import Any

import pytest
from fastapi import HTTPException

from armada_forge import corpora


class FakeRequest:
    def __init__(self, body: bytes, filename: str) -> None:
        self._body = body
        self.query_params = {"filename": filename}

    async def body(self) -> bytes:
        return self._body


class RecordingDB:
    def __init__(self) -> None:
        self.inserted: list[tuple[Any, ...]] = []
        self.existing: dict[str, Any] | None = None

    def query_one(self, sql: str, params: Any = None) -> dict[str, Any] | None:
        flat = " ".join(sql.split())
        if "FROM corpora" in flat:
            return {"corpus_id": "c1", "name": "recipes"}
        if "FROM sources" in flat:
            return self.existing
        if flat.startswith("INSERT INTO sources"):
            self.inserted.append(params)
            return {
                "source_id": "s1",
                "corpus_id": params[0],
                "type": "upload",
                "location": params[1],
            }
        return None


def test_filename_rejects_a_path() -> None:
    with pytest.raises(ValueError):
        corpora.normalize_upload_filename("../secret.md")
    with pytest.raises(ValueError):
        corpora.normalize_upload_filename("notes/today.md")


def test_filename_accepts_a_plain_document_name() -> None:
    assert corpora.normalize_upload_filename("Kitchen-Notes.md") == "Kitchen-Notes.md"


@pytest.mark.asyncio
async def test_upload_writes_the_file_and_registers_the_source(
    monkeypatch: pytest.MonkeyPatch, tmp_path: Path
) -> None:
    db = RecordingDB()
    monkeypatch.setattr(corpora, "db", db)
    monkeypatch.setattr(corpora, "UPLOAD_ROOT", tmp_path)
    monkeypatch.setattr(corpora, "_code_extensions", frozenset({".py"}))

    row = await corpora.upload_corpus_document(
        "c1", FakeRequest(b"# broth\n", "broth.md")  # type: ignore[arg-type]
    )

    written = tmp_path / "c1" / "broth.md"
    assert written.read_bytes() == b"# broth\n"
    assert row["location"] == "c1/broth.md"
    assert db.inserted == [("c1", "c1/broth.md", [], [])]


@pytest.mark.asyncio
async def test_upload_refuses_a_type_ingestion_would_skip(
    monkeypatch: pytest.MonkeyPatch, tmp_path: Path
) -> None:
    db = RecordingDB()
    monkeypatch.setattr(corpora, "db", db)
    monkeypatch.setattr(corpora, "UPLOAD_ROOT", tmp_path)
    monkeypatch.setattr(corpora, "_code_extensions", frozenset())

    with pytest.raises(HTTPException) as caught:
        await corpora.upload_corpus_document(
            "c1", FakeRequest(b"MZ", "payload.exe")  # type: ignore[arg-type]
        )

    assert caught.value.status_code == 400
    assert db.inserted == []
    assert list(tmp_path.rglob("*")) == []
