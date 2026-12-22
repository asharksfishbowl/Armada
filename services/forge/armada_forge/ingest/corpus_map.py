"""Operator map of a Corpus embedding space.

Each chunk is a unit vector in 384 dimensions. Retrieval ranks those vectors by cosine
distance. This module projects the same vectors onto three principal axes so the
dashboard can draw them. The projection is a picture of that space. Neighbor ranks are
still computed in the full 384 dimensions, by cosine similarity.

This is an operator view of the index forge writes. It is not agent retrieval: the
daemon still owns hybrid search, including the full-text channel, at run time.
"""

from __future__ import annotations

from typing import Any

import numpy as np

from armada_forge.ingest.embedder import MODEL_ID

DIMENSIONS = 384
PLOT_LIMIT = 2000
NEIGHBOR_LIMIT = 5
PREVIEW_CHARS = 220
QUERY_LIMIT = 500


def parse_embedding(value: object) -> np.ndarray:
    """Return one 384-d vector from the text form pgvector gives psycopg."""
    if isinstance(value, str):
        text = value.strip()
        if text.startswith("[") and text.endswith("]"):
            text = text[1:-1]
        array = np.array([float(part) for part in text.split(",") if part.strip()], dtype=np.float64)
    else:
        array = np.asarray(value, dtype=np.float64).reshape(-1)
    if array.shape != (DIMENSIONS,):
        raise ValueError(f"embedding has shape {array.shape}, expected ({DIMENSIONS},)")
    return array


def preview_text(content: str) -> str:
    collapsed = " ".join(content.split())
    if len(collapsed) <= PREVIEW_CHARS:
        return collapsed
    return collapsed[: PREVIEW_CHARS - 1].rstrip() + "…"


def _unit(vector: np.ndarray) -> np.ndarray:
    norm = float(np.linalg.norm(vector))
    if norm == 0.0:
        return vector
    return vector / norm


def pca_basis(matrix: np.ndarray) -> tuple[np.ndarray, np.ndarray, list[float]]:
    """Fit a 3-axis PCA basis on the chunk matrix.

    The sign of each axis is fixed by its largest loading so a reload does not mirror
    the map. Axes past the rank of the data stay zero.
    """
    if matrix.ndim != 2 or matrix.shape[1] != DIMENSIONS:
        raise ValueError("PCA expects an n-by-384 matrix")
    count = matrix.shape[0]
    if count == 0:
        return np.zeros(DIMENSIONS), np.zeros((3, DIMENSIONS)), [0.0, 0.0, 0.0]

    mean = matrix.mean(axis=0)
    components = np.zeros((3, DIMENSIONS))
    explained = [0.0, 0.0, 0.0]
    if count == 1:
        return mean, components, explained

    centered = matrix - mean
    _u, singular, vt = np.linalg.svd(centered, full_matrices=False)
    rank = min(3, vt.shape[0])
    components[:rank] = vt[:rank]
    variance = (singular**2) / (count - 1)
    total = float(variance.sum())
    if total > 0.0:
        for index in range(rank):
            explained[index] = float(variance[index] / total)
    for index in range(3):
        pivot = int(np.argmax(np.abs(components[index])))
        if components[index, pivot] < 0.0:
            components[index] *= -1.0
    return mean, components, explained


def project(vector: np.ndarray, mean: np.ndarray, components: np.ndarray) -> tuple[float, float, float]:
    coords = (vector - mean) @ components.T
    return float(coords[0]), float(coords[1]), float(coords[2])


def cosine_neighbors(
    query: np.ndarray,
    matrix: np.ndarray,
    rows: list[dict[str, Any]],
    plotted_ids: set[str],
    limit: int = NEIGHBOR_LIMIT,
) -> list[dict[str, Any]]:
    """Rank chunks by cosine similarity in the full embedding space."""
    if matrix.shape[0] == 0:
        return []
    query_unit = _unit(query)
    norms = np.linalg.norm(matrix, axis=1)
    norms[norms == 0.0] = 1.0
    scores = (matrix / norms[:, None]) @ query_unit
    order = np.argsort(-scores, kind="stable")
    neighbors: list[dict[str, Any]] = []
    for index in order[:limit]:
        row = rows[int(index)]
        chunk_id = str(row["chunk_id"])
        neighbors.append(
            {
                "chunk_id": chunk_id,
                "source_path": row["source_path"],
                "preview": preview_text(str(row["content"])),
                "similarity": round(float(scores[int(index)]), 4),
                "plotted": chunk_id in plotted_ids,
            }
        )
    return neighbors


def build_corpus_map(
    corpus_id: str,
    rows: list[dict[str, Any]],
    query_text: str | None = None,
    query_vector: list[float] | None = None,
) -> dict[str, Any]:
    """Project stored chunk embeddings and, when asked, place a query among them."""
    vectors = [parse_embedding(row["embedding"]) for row in rows]
    matrix = np.vstack(vectors) if vectors else np.zeros((0, DIMENSIONS))
    mean, components, variance = pca_basis(matrix)

    plotted_rows = rows[:PLOT_LIMIT]
    plotted_ids = {str(row["chunk_id"]) for row in plotted_rows}
    points: list[dict[str, Any]] = []
    for row, vector in zip(plotted_rows, vectors[:PLOT_LIMIT], strict=True):
        x, y, z = project(vector, mean, components)
        points.append(
            {
                "chunk_id": str(row["chunk_id"]),
                "source_path": row["source_path"],
                "start_line": row["start_line"],
                "end_line": row["end_line"],
                "token_count": row["token_count"],
                "preview": preview_text(str(row["content"])),
                "x": x,
                "y": y,
                "z": z,
            }
        )

    query_payload: dict[str, Any] | None = None
    if query_text is not None and query_vector is not None:
        query = parse_embedding(query_vector)
        qx, qy, qz = project(query, mean, components)
        query_payload = {
            "text": query_text,
            "x": qx,
            "y": qy,
            "z": qz,
            "neighbors": cosine_neighbors(query, matrix, rows, plotted_ids),
        }

    return {
        "corpus_id": corpus_id,
        "model": MODEL_ID,
        "dimensions": DIMENSIONS,
        "metric": "cosine",
        "projection": "pca",
        "chunk_count": len(rows),
        "plotted": len(points),
        "truncated": len(rows) > len(points),
        "variance": variance,
        "points": points,
        "query": query_payload,
    }
