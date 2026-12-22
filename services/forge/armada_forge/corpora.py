"""Corpus CRUD, Sources, ingestion trigger, and seeding.

Training R5, R5a, R6, R7; Agent Definition R36; Unresolved Dependency 3.

INVARIANT 4 — a Corpus is referenced by `name`, never by `corpus_id`, in every Agent
definition. `name` is therefore immutable after creation (R5): a definition file authored
on one installation stays valid on another that has a Corpus of the same name, and a
ModelBinding tag embedding that name can never become ambiguous.
"""

from __future__ import annotations

import asyncio
import re
import threading
from pathlib import Path
from typing import Any

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, Field

from armada_forge import db
from armada_forge.ingest import job as ingest_job
from armada_forge.ingest.corpus_map import QUERY_LIMIT, build_corpus_map
from armada_forge.ingest.directory_source import path_is_within, validate_directory_location
from armada_forge.ingest.embedder import embed
from armada_forge.ingest.extractor import PROSE_EXTENSIONS
from armada_forge.ingest.sources import UPLOAD_ROOT

router = APIRouter()

NAME_PATTERN = re.compile(r"^[a-z0-9-]+$")

# Set by main.py at startup. The ingestion worker needs the loop to push progress frames
# back across the thread boundary, and the extension set to decide chunking strategy.
_loop: asyncio.AbstractEventLoop | None = None
_code_extensions: frozenset[str] = frozenset()


def configure(loop: asyncio.AbstractEventLoop, code_extensions: frozenset[str]) -> None:
    global _loop, _code_extensions
    _loop = loop
    _code_extensions = code_extensions


class CorpusCreate(BaseModel):
    name: str = Field(..., description="Immutable, ^[a-z0-9-]+$")
    description: str = ""


class SourceCreate(BaseModel):
    type: str
    location: str
    include_globs: list[str] = Field(default_factory=list)
    exclude_globs: list[str] = Field(default_factory=list)


VALID_SOURCE_TYPES = frozenset({"git", "web", "directory", "upload"})

# A document the browser can send. The supplied-JSONL cap is 64 MiB; corpus documents are
# usually smaller, and the body is held in memory before it is written.
MAX_UPLOAD_BYTES = 32 * 1024 * 1024
UPLOAD_FILENAME = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$")


def normalize_upload_filename(filename: str) -> str:
    """Return a filename safe to store under UPLOAD_ROOT, or raise ValueError.

    The name is constrained rather than rewritten. A rejected name is a clear 400; a
    silently changed one would register a Source the operator cannot find again.
    """
    if not filename or filename != Path(filename).name or "/" in filename or "\\" in filename:
        raise ValueError("filename must be a single file name with no path")
    if not UPLOAD_FILENAME.fullmatch(filename):
        raise ValueError(
            "filename must start with a letter or digit and contain only letters, digits, dots, underscores, and hyphens"
        )
    return filename


def upload_extension_allowed(filename: str, code_extensions: frozenset[str]) -> bool:
    suffix = Path(filename).suffix.lower()
    return suffix in PROSE_EXTENSIONS or suffix in code_extensions


def _corpus_or_404(corpus_id: str) -> dict[str, Any]:
    row = db.query_one("SELECT * FROM corpora WHERE corpus_id = %s", (corpus_id,))
    if row is None:
        raise HTTPException(status_code=404, detail=f"no Corpus with corpus_id {corpus_id}")
    return row


@router.post("/corpora", status_code=201)
def create_corpus(payload: CorpusCreate) -> dict[str, Any]:
    """R5 — create a Corpus. `name` is unique and immutable."""
    if not NAME_PATTERN.match(payload.name):
        # Edge 24 — two names differing only by case would make a ModelBinding tag
        # ambiguous, so the constraint is enforced here as well as in the schema domain.
        raise HTTPException(
            status_code=400,
            detail=f"name `{payload.name}` must match ^[a-z0-9-]+$",
        )

    existing = db.query_one("SELECT corpus_id FROM corpora WHERE name = %s", (payload.name,))
    if existing is not None:
        raise HTTPException(status_code=409, detail=f"a Corpus named `{payload.name}` already exists")

    row = db.query_one(
        """
        INSERT INTO corpora (name, description) VALUES (%s, %s)
        RETURNING corpus_id, name, description, created_at, last_ingested_at
        """,
        (payload.name, payload.description),
    )
    assert row is not None
    return row


@router.get("/corpora")
def list_corpora() -> list[dict[str, Any]]:
    """R5a — the daemon calls this to resolve an Agent's `corpus.name` to a corpus_id."""
    return db.query(
        """
        SELECT c.corpus_id, c.name, c.description, c.last_ingested_at,
               (SELECT count(*) FROM chunks  ch WHERE ch.corpus_id = c.corpus_id) AS chunk_count,
               (SELECT count(*) FROM sources s  WHERE s.corpus_id  = c.corpus_id) AS source_count
          FROM corpora c
         ORDER BY c.name
        """
    )


@router.get("/corpora/{corpus_id}")
def get_corpus(corpus_id: str) -> dict[str, Any]:
    """R5a — the same fields as the list, plus Sources and the most recent job."""
    corpus = _corpus_or_404(corpus_id)
    counts = db.query_one(
        """
        SELECT (SELECT count(*) FROM chunks  WHERE corpus_id = %(cid)s) AS chunk_count,
               (SELECT count(*) FROM sources WHERE corpus_id = %(cid)s) AS source_count
        """,
        {"cid": corpus_id},
    )
    sources_rows = db.query(
        "SELECT * FROM sources WHERE corpus_id = %s ORDER BY created_at",
        (corpus_id,),
    )
    latest_job = db.query_one(
        """
        SELECT * FROM ingestion_jobs
         WHERE corpus_id = %s
         ORDER BY started_at DESC
         LIMIT 1
        """,
        (corpus_id,),
    )
    return {**corpus, **(counts or {}), "sources": sources_rows, "latest_job": latest_job}


@router.delete("/corpora/{corpus_id}")
def delete_corpus(corpus_id: str) -> dict[str, Any]:
    """Unresolved Dependency 3, ADDED.

    Semantics are already fixed by Training edge 16 and need no new decision: the Corpus
    and its chunks are deleted, but ADAPTERS TRAINED FROM IT ARE RETAINED and keep
    serving, with their ModelBinding tags unaffected. That is why `adapters.corpus_name`
    is text rather than a foreign key — the tag embeds the name, and a served model must
    not stop resolving because its training corpus was cleaned up.
    """
    _corpus_or_404(corpus_id)

    # Delete the chunks explicitly rather than counting them and letting the cascade do it:
    # the rowcount IS the number to report, so this is one pass over the rows instead of two.
    chunks_deleted = db.execute("DELETE FROM chunks WHERE corpus_id = %s", (corpus_id,))
    # sources cascade from the corpora row (migration 002).
    db.execute("DELETE FROM corpora WHERE corpus_id = %s", (corpus_id,))

    return {
        "deleted": corpus_id,
        "chunks_deleted": chunks_deleted,
        "adapters_retained": True,
    }


@router.post("/corpora/{corpus_id}/sources", status_code=201)
def add_source(corpus_id: str, payload: SourceCreate) -> dict[str, Any]:
    """R6 — register a Source."""
    _corpus_or_404(corpus_id)

    if payload.type not in VALID_SOURCE_TYPES:
        raise HTTPException(
            status_code=400,
            detail=f"type `{payload.type}` must be one of {', '.join(sorted(VALID_SOURCE_TYPES))}",
        )

    # R8b — a `directory` Source names a path forge opens from INSIDE its container. An
    # unmounted path is simply not there, and the old behaviour was to walk an empty tree
    # and report success. Rejected HERE, where the operator is standing, and BEFORE any
    # row is written: a rejected registration that left a row behind would reproduce the
    # original defect one layer down, since ingestion would walk the unreadable path
    # exactly as before.
    #
    # Only `directory` is checked, and that is the honest shape rather than a gap: `git`
    # and `web` could only be validated by reaching the network, which would turn this
    # endpoint into an egress call on a platform whose default path deliberately makes
    # none; `upload` is already confined to UPLOAD_ROOT in sources.py and fails loudly via
    # edge 1. `directory` is the one type with a locally-checkable, silently-empty failure.
    if payload.type == "directory":
        problem = validate_directory_location(payload.location)
        if problem:
            raise HTTPException(status_code=400, detail=problem)

    row = db.query_one(
        """
        INSERT INTO sources (corpus_id, type, location, include_globs, exclude_globs)
        VALUES (%s, %s, %s, %s, %s)
        RETURNING *
        """,
        (corpus_id, payload.type, payload.location, payload.include_globs, payload.exclude_globs),
    )
    assert row is not None
    return row


@router.post("/corpora/{corpus_id}/uploads", status_code=201)
async def upload_corpus_document(corpus_id: str, request: Request) -> dict[str, Any]:
    """Write a document under the upload root and register it as an upload Source.

    Ingestion already accepts an `upload` Source, but only for a file that is already
    under `/data/uploads`. The dashboard has no other way to put a document there, so
    building the vector database from the browser stopped at "place the file on the host".
    """
    corpus = _corpus_or_404(corpus_id)
    corpus_id = str(corpus["corpus_id"])

    filename = request.query_params.get("filename", "")
    try:
        filename = normalize_upload_filename(filename)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    if not upload_extension_allowed(filename, _code_extensions):
        allowed = ", ".join(sorted(PROSE_EXTENSIONS | _code_extensions))
        raise HTTPException(
            status_code=400,
            detail=f"`{filename}` is not an ingestible type. Accepted extensions: {allowed}",
        )

    body = await request.body()
    if len(body) == 0:
        raise HTTPException(status_code=400, detail="the upload is empty")
    if len(body) > MAX_UPLOAD_BYTES:
        raise HTTPException(
            status_code=413,
            detail=f"the upload is {len(body)} bytes, above the {MAX_UPLOAD_BYTES} byte limit",
        )

    root = UPLOAD_ROOT.resolve()
    directory = (root / corpus_id).resolve()
    if not path_is_within(directory, root):
        raise HTTPException(status_code=400, detail="corpus id does not resolve under the upload root")
    directory.mkdir(parents=True, exist_ok=True)
    target = (directory / filename).resolve()
    if not path_is_within(target, root):
        raise HTTPException(status_code=400, detail="filename does not resolve under the upload root")
    target.write_bytes(body)

    location = f"{corpus_id}/{filename}"
    existing = db.query_one(
        "SELECT * FROM sources WHERE corpus_id = %s AND type = 'upload' AND location = %s",
        (corpus_id, location),
    )
    if existing is not None:
        return existing

    row = db.query_one(
        """
        INSERT INTO sources (corpus_id, type, location, include_globs, exclude_globs)
        VALUES (%s, 'upload', %s, %s, %s)
        RETURNING *
        """,
        (corpus_id, location, [], []),
    )
    assert row is not None
    return row


@router.post("/corpora/{corpus_id}/ingest", status_code=202)
def start_ingestion(corpus_id: str) -> dict[str, Any]:
    """R7 — start a job over every Source. Returns BEFORE ingestion completes."""
    _corpus_or_404(corpus_id)

    if db.scalar("SELECT count(*) FROM sources WHERE corpus_id = %s", (corpus_id,)) == 0:
        # Edge 2 — a zero-Source Corpus returns 400 and creates NO job. A job row that
        # could never do anything would show up in the dashboard as a phantom ingestion.
        raise HTTPException(
            status_code=400,
            detail=f"Corpus {corpus_id} has no Sources; add one before ingesting",
        )

    # Edge 18 — a second concurrent ingest returns 409 NAMING THE IN-FLIGHT job_id, so the
    # caller can follow the existing job rather than guess why it was refused. The partial
    # unique index in migration 002 is the real guard; this check produces the good error.
    in_flight = db.query_one(
        "SELECT job_id FROM ingestion_jobs WHERE corpus_id = %s AND status = 'running'",
        (corpus_id,),
    )
    if in_flight is not None:
        raise HTTPException(
            status_code=409,
            detail=f"ingestion already running for this Corpus: job_id {in_flight['job_id']}",
        )

    row = db.query_one(
        "INSERT INTO ingestion_jobs (corpus_id) VALUES (%s) RETURNING job_id",
        (corpus_id,),
    )
    assert row is not None
    job_id = str(row["job_id"])

    # Ingestion is CPU-bound (embedding) and IO-bound (cloning); running it inline would
    # block the event loop and every concurrent request. A thread keeps R7's "returns
    # before ingestion completes" true.
    threading.Thread(
        target=ingest_job.run_ingestion,
        args=(job_id, corpus_id, _code_extensions, _loop),
        name=f"ingest-{job_id[:8]}",
        daemon=True,
    ).start()

    return {"job_id": job_id, "corpus_id": corpus_id, "status": "running"}


@router.get("/corpora/{corpus_id}/map")
def corpus_embedding_map(corpus_id: str, q: str | None = None) -> dict[str, Any]:
    """Project this Corpus onto three principal axes for the dashboard map.

    Neighbor ranks, when `q` is present, use cosine similarity in all 384 dimensions.
    The picture is the projection. Agent retrieval stays on the daemon.
    """
    corpus = _corpus_or_404(corpus_id)
    corpus_id = str(corpus["corpus_id"])

    query_text: str | None = None
    if q is not None:
        query_text = q.strip()
        if query_text == "":
            query_text = None
        elif len(query_text) > QUERY_LIMIT:
            raise HTTPException(
                status_code=400,
                detail=f"query is {len(query_text)} characters, above the {QUERY_LIMIT} character limit",
            )

    rows = db.query(
        """
        SELECT chunk_id, source_path, start_line, end_line, token_count, content, embedding
          FROM chunks
         WHERE corpus_id = %s
         ORDER BY source_path, start_line NULLS FIRST, chunk_id
        """,
        (corpus_id,),
    )

    query_vector: list[float] | None = None
    if query_text is not None:
        if not rows:
            raise HTTPException(
                status_code=400,
                detail="this Corpus has no chunks; ingest it before placing a query on the map",
            )
        query_vector = embed([query_text])[0]

    return build_corpus_map(corpus_id, rows, query_text, query_vector)


@router.get("/corpora/{corpus_id}/jobs")
def list_jobs(corpus_id: str) -> list[dict[str, Any]]:
    _corpus_or_404(corpus_id)
    return db.query(
        "SELECT * FROM ingestion_jobs WHERE corpus_id = %s ORDER BY started_at DESC LIMIT 50",
        (corpus_id,),
    )


def seed_corpora(seeds: list[dict[str, Any]]) -> list[str]:
    """Agent Definition R36 — seed Corpora on first startup.

    WHY THIS EXISTS. Both shipped example Agents reference Corpora by name, and R16 fails
    validation when a named Corpus is absent. Without seeding, a fresh installation ships
    two example Agents that both fail to load — the first thing a new operator sees would
    be two validation errors.

    IDEMPOTENT, AND NEVER TOUCHES AN EXISTING CORPUS. An operator who has since added
    Sources to `recipes` does not lose them on restart, which is why this inserts only
    when absent rather than upserting.
    """
    created: list[str] = []
    for seed in seeds:
        name = seed.get("name")
        if not name:
            continue
        existing = db.query_one("SELECT corpus_id FROM corpora WHERE name = %s", (name,))
        if existing is not None:
            continue
        db.execute(
            "INSERT INTO corpora (name, description) VALUES (%s, %s)",
            (name, seed.get("description", "")),
        )
        created.append(name)
    return created
