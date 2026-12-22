"""The corpus map projects stored embeddings and ranks neighbors in 384 dimensions."""

from __future__ import annotations

import numpy as np
import pytest
from fastapi import HTTPException

from armada_forge import corpora
from armada_forge.ingest import corpus_map


def _axis(index: int, scale: float = 1.0) -> list[float]:
    vector = np.zeros(corpus_map.DIMENSIONS)
    vector[index] = scale
    return vector.tolist()


def _row(chunk_id: str, path: str, embedding: list[float], content: str) -> dict:
    return {
        "chunk_id": chunk_id,
        "source_path": path,
        "start_line": 1,
        "end_line": 4,
        "token_count": 12,
        "content": content,
        "embedding": "[" + ",".join(str(value) for value in embedding) + "]",
    }


def test_parse_embedding_reads_the_pgvector_text_form() -> None:
    parsed = corpus_map.parse_embedding("[" + ",".join(["0.5"] + ["0"] * 383) + "]")
    assert parsed.shape == (384,)
    assert parsed[0] == 0.5


def test_two_clusters_separate_on_the_first_axis() -> None:
    rows = [
        _row("a1", "soup.md", _axis(0), "broth"),
        _row("a2", "soup.md", _axis(0, 0.9), "stock"),
        _row("b1", "cake.md", _axis(1), "sponge"),
        _row("b2", "cake.md", _axis(1, 0.8), "icing"),
    ]
    mapped = corpus_map.build_corpus_map("c1", rows)
    by_id = {point["chunk_id"]: point for point in mapped["points"]}
    soup = (by_id["a1"]["x"] + by_id["a2"]["x"]) / 2
    cake = (by_id["b1"]["x"] + by_id["b2"]["x"]) / 2
    assert abs(soup - cake) > abs(by_id["a1"]["x"] - by_id["a2"]["x"])
    assert mapped["variance"][0] > mapped["variance"][1]
    assert mapped["dimensions"] == 384
    assert mapped["projection"] == "pca"
    assert mapped["metric"] == "cosine"


def test_a_query_is_ranked_in_full_space_and_does_not_refit_the_chunks() -> None:
    rows = [
        _row("a1", "soup.md", _axis(0), "broth"),
        _row("b1", "cake.md", _axis(1), "sponge"),
    ]
    plain = corpus_map.build_corpus_map("c1", rows)
    placed = corpus_map.build_corpus_map("c1", rows, "how do I make broth", _axis(0, 0.95))
    assert [point["x"] for point in plain["points"]] == [point["x"] for point in placed["points"]]
    assert placed["query"]["neighbors"][0]["chunk_id"] == "a1"
    assert placed["query"]["neighbors"][0]["similarity"] > placed["query"]["neighbors"][1]["similarity"]
    soup = next(point for point in placed["points"] if point["chunk_id"] == "a1")
    cake = next(point for point in placed["points"] if point["chunk_id"] == "b1")
    query = placed["query"]
    assert abs(query["x"] - soup["x"]) < abs(query["x"] - cake["x"])


def test_reload_keeps_the_axis_sign() -> None:
    rows = [
        _row("a1", "soup.md", _axis(0), "broth"),
        _row("b1", "cake.md", _axis(1), "sponge"),
    ]
    first = corpus_map.build_corpus_map("c1", rows)
    second = corpus_map.build_corpus_map("c1", list(reversed(rows)))
    first_x = {point["chunk_id"]: point["x"] for point in first["points"]}
    second_x = {point["chunk_id"]: point["x"] for point in second["points"]}
    assert first_x["a1"] == pytest.approx(second_x["a1"])
    assert first_x["b1"] == pytest.approx(second_x["b1"])


def test_plot_cap_still_ranks_every_chunk() -> None:
    rows = [
        _row("a1", "a.md", _axis(0), "one"),
        _row("b1", "b.md", _axis(1), "two"),
        _row("c1", "c.md", _axis(2), "three"),
    ]
    original = corpus_map.PLOT_LIMIT
    corpus_map.PLOT_LIMIT = 2
    try:
        mapped = corpus_map.build_corpus_map("c1", rows, "near three", _axis(2))
    finally:
        corpus_map.PLOT_LIMIT = original
    assert mapped["truncated"] is True
    assert mapped["plotted"] == 2
    assert mapped["query"]["neighbors"][0]["chunk_id"] == "c1"
    assert mapped["query"]["neighbors"][0]["plotted"] is False


def test_map_route_rejects_a_query_before_any_chunk_exists(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(corpora, "_corpus_or_404", lambda corpus_id: {"corpus_id": corpus_id})
    monkeypatch.setattr(corpora.db, "query", lambda sql, params=None: [])
    with pytest.raises(HTTPException) as caught:
        corpora.corpus_embedding_map("c1", "broth")
    assert caught.value.status_code == 400


def test_map_route_returns_the_projection(monkeypatch: pytest.MonkeyPatch) -> None:
    rows = [_row("a1", "soup.md", _axis(0), "A long simmer makes the broth.")]
    monkeypatch.setattr(corpora, "_corpus_or_404", lambda corpus_id: {"corpus_id": "c1"})
    monkeypatch.setattr(corpora.db, "query", lambda sql, params=None: rows)
    mapped = corpora.corpus_embedding_map("c1")
    assert mapped["chunk_count"] == 1
    assert mapped["points"][0]["preview"] == "A long simmer makes the broth."
    assert mapped["query"] is None
