"""The fact-change test, alone and through the gate."""

from __future__ import annotations

import re
from pathlib import Path

import pytest
import yaml

from armada_forge.config import ConfigError, load_config
from armada_forge.eval import fact_change
from armada_forge.eval.gate import compare
from test_eval_gate import ADAPTER_ID, FakeDB, _adapter_row, _gate, _write_eval_split


class Reader:
    """Answers from the records, following a crate to its room."""

    def generate(self, prompt: str, max_new_tokens: int = 256) -> str:
        asked = re.search(r"Which room is the (.+) in\?", prompt)
        if asked is None:
            return "plain text answer"
        item = asked.group(1)
        crate = re.search(rf"The {item} is packed in crate (\d)", prompt)
        subject = f"Crate {crate.group(1)}" if crate else f"The {item}"
        return " " + re.search(rf"- {subject} is in the (\w+)\.", prompt).group(1) + ".\nmore"


class Constant:
    def generate(self, prompt: str, max_new_tokens: int = 256) -> str:
        return "cellar"


def test_pairs_are_repeatable_and_change_exactly_one_record() -> None:
    pairs = fact_change.build_pairs(20)
    assert pairs == fact_change.build_pairs(20)
    assert [pair.kind for pair in pairs].count("change") == 20
    for pair in pairs:
        before, after = pair.original_prompt.splitlines(), pair.changed_prompt.splitlines()
        assert sum(a != b for a, b in zip(before, after, strict=True)) == 1
        assert (pair.original_answer != pair.changed_answer) == (pair.kind == "change")


def test_a_model_that_reads_the_records_scores_full_marks() -> None:
    scores = fact_change.score(Reader(), fact_change.build_pairs(20))
    assert scores == {"fact_change_rate": 1.0, "fact_hold_rate": 1.0, "fact_pairs": 40}


def test_a_constant_answer_never_passes_a_change_pair() -> None:
    assert fact_change.score(Constant(), fact_change.build_pairs(20))["fact_change_rate"] == 0.0


@pytest.mark.parametrize(
    ("completion", "expected"),
    [
        (" Cellar.\nThe attic is next", "cellar"),
        ("<think>attic or cellar</think>\nattic", "attic"),
        ("cellar or attic", None),
        ("somewhere", None),
        ("", None),
    ],
)
def test_reading_an_answer(completion: str, expected: str | None) -> None:
    assert fact_change.read_answer(completion) == expected


def test_scores_only_affect_promotion_when_configured() -> None:
    better = {"held_out_perplexity": 5.0, "fact_change_rate": 0.9, "fact_hold_rate": 0.9}
    worse = {"held_out_perplexity": 4.0, "fact_change_rate": 0.1, "fact_hold_rate": 0.9}
    assert compare(worse, better)[0] is True
    assert compare(worse, better, fact_change_blocks=True)[0] is False


@pytest.mark.parametrize(("blocks", "status"), [(False, "promoted"), (True, "rejected")])
def test_the_gate_records_the_scores_and_obeys_the_setting(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch, blocks: bool, status: str
) -> None:
    db = FakeDB(_adapter_row("quality", _write_eval_split(tmp_path), tmp_path))
    gate = _gate(db, monkeypatch)
    gate.fact_pairs, gate.fact_change_blocks = 4, blocks
    make_scorer = gate._scorer_factory

    def factory(hf_id: str, adapter_path: Path | None):
        scorer = make_scorer(hf_id, adapter_path)
        if adapter_path is None:
            scorer.generate = Reader().generate
        return scorer

    gate._scorer_factory = factory
    assert gate.run(ADAPTER_ID).status == status
    row = db.evaluations[0]
    assert row["candidate_scores"]["fact_change_rate"] == 0.0
    assert row["baseline_scores"]["fact_change_rate"] == 1.0


def test_the_shipped_config_runs_the_test_without_blocking(config_dir: Path) -> None:
    assert load_config(config_dir).eval_config["fact_change"] == {"pairs": 24, "blocks_promotion": False}


@pytest.mark.parametrize(
    "settings",
    [{"pairs": -1}, {"pairs": 201}, {"pairs": True}, {"pairs": 0, "blocks_promotion": True},
     {"pairs": 4, "blocks_promotion": "no"}, [1]],
)
def test_bad_settings_stop_startup(config_copy: Path, settings: object) -> None:
    path = config_copy / "eval.yaml"
    raw = yaml.safe_load(path.read_text())
    raw["fact_change"] = settings
    path.write_text(yaml.safe_dump(raw))
    with pytest.raises(ConfigError, match="fact_change"):
        load_config(config_copy)
