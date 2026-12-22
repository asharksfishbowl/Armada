"""Operator names on training runs, stored in config rather than a new column."""

from __future__ import annotations

import pytest
from fastapi import HTTPException

from armada_forge.training import runs
from test_training_runs import _payload, wired  # noqa: F401 - fixture re-export


def test_a_named_run_stores_the_name_in_config(wired) -> None:
    db = wired(eval_split_path=None, mode="smoke")

    result = runs.start_training_run(_payload(name="kitchen-notes"))

    assert result["name"] == "kitchen-notes"
    assert db.inserted[0]["config"]["name"] == "kitchen-notes"
    assert db.inserted[0]["total_steps"] == 20


def test_an_invalid_name_is_refused_before_a_row_is_written(wired) -> None:
    db = wired(eval_split_path=None, mode="smoke")

    with pytest.raises(HTTPException) as caught:
        runs.start_training_run(_payload(name="Kitchen Notes"))

    assert caught.value.status_code == 400
    assert "name" in str(caught.value.detail)
    assert db.inserted == []


def test_a_duplicate_name_is_refused(wired, monkeypatch: pytest.MonkeyPatch) -> None:
    db = wired(eval_split_path=None, mode="smoke")
    original = db.query_one

    def query_one(sql: str, params=None):
        if "config->>'name'" in sql:
            return {"training_run_id": "already"}
        return original(sql, params)

    monkeypatch.setattr(db, "query_one", query_one)

    with pytest.raises(HTTPException) as caught:
        runs.start_training_run(_payload(name="kitchen-notes"))

    assert caught.value.status_code == 409
    assert db.inserted == []


def test_operator_name_reads_config_json() -> None:
    assert runs.operator_name({"name": "kitchen-notes"}) == "kitchen-notes"
    assert runs.operator_name('{"name": "kitchen-notes"}') == "kitchen-notes"
    assert runs.operator_name({"effective": {}}) is None
