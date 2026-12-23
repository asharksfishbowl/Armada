"""Routes for the optional Geometric Reasoner demo."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from armada_forge.demos.reasoner import Busy, NotAPuzzle, NotReady, reasoner

router = APIRouter()

BASE = "/demos/geometric-reasoner"


class DownloadRequest(BaseModel):
    accept_terms: bool = False


class AskRequest(BaseModel):
    question: str = Field(min_length=1, max_length=6000)


@router.get(BASE)
def reasoner_status() -> dict[str, Any]:
    return reasoner.status()


@router.post(f"{BASE}/download", status_code=202)
def download_reasoner(body: DownloadRequest) -> dict[str, Any]:
    if not body.accept_terms:
        raise HTTPException(
            status_code=400,
            detail="Accept Sophontic's licence terms first. See THIRD_PARTY_NOTICES.md.",
        )
    try:
        reasoner.start_download()
    except Busy as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    return reasoner.status()


@router.delete(BASE)
def remove_reasoner() -> dict[str, Any]:
    try:
        reasoner.remove()
    except Busy as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    return reasoner.status()


@router.post(f"{BASE}/ask")
def ask_reasoner(body: AskRequest) -> dict[str, str]:
    try:
        return {"answer": reasoner.ask(body.question)}
    except NotAPuzzle as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except NotReady as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
