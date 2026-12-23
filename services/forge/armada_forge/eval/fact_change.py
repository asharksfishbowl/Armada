"""The fact-change test: does the model use the facts it is given?

Perplexity shows that training did not damage a model. It says nothing about whether the
model reads its context, which is what an Agent bound to a Corpus depends on. This asks the
same question twice, with one record changed between the two:

  * CHANGE pair: the record that decides the answer changes, so the answer must change.
  * HOLD pair:   an unrelated record changes, so the answer must stay the same.

A pair counts only when BOTH answers are right. Always giving one answer therefore scores
zero on change pairs, and reacting to any edit at all scores badly on hold pairs.

THE RECORDS ARE GENERATED HERE. The paired design is a published evaluation idea (see
docs/References.md); no third-party code, prompt, or dataset is used. The seed is fixed, so
the candidate and the baseline answer the same questions and a re-run repeats the result.
"""

from __future__ import annotations

import random
import re
from dataclasses import dataclass

from armada_forge.eval.scoring import Scorer

SEED = 20261223
# A place name is a few tokens. The gate's normal completion budget would spend most of the
# run generating text after the answer.
ANSWER_MAX_NEW_TOKENS = 8

METRICS = ("fact_change_rate", "fact_hold_rate")

_ITEMS = (
    "brass lantern", "canvas tent", "copper kettle", "first aid kit", "hand drill",
    "ledger book", "paint sprayer", "rope ladder", "spare wheel", "tool chest",
)
_PLACES = (
    "attic", "boathouse", "cellar", "garage", "greenhouse", "kitchen", "library",
    "office", "pantry", "stable", "warehouse", "workshop",
)
_THINK = re.compile(r"<think>.*?(</think>|$)", re.DOTALL)


@dataclass(frozen=True)
class FactPair:
    kind: str  # "change" or "hold"
    original_prompt: str
    original_answer: str
    changed_prompt: str
    changed_answer: str


def _prompt(records: list[str], item: str) -> str:
    listed = "\n".join(f"- {record}" for record in records)
    return (
        "Read the records, then answer with the name of the room only.\n\n"
        f"Records:\n{listed}\n\n"
        f"Question: Which room is the {item} in?\nAnswer: The {item} is in the"
    )


def _records(locations: dict[str, str], crates: dict[str, int], order: list[str]) -> list[str]:
    lines: list[str] = []
    for item in order:
        if item in crates:
            # Two records decide this answer, so the model has to join them.
            lines.append(f"The {item} is packed in crate {crates[item]}.")
            lines.append(f"Crate {crates[item]} is in the {locations[item]}.")
        else:
            lines.append(f"The {item} is in the {locations[item]}.")
    return lines


def build_pairs(per_kind: int, seed: int = SEED) -> list[FactPair]:
    """`per_kind` change pairs and `per_kind` hold pairs, half of each needing two records."""
    rng = random.Random(seed)
    pairs: list[FactPair] = []
    for index in range(per_kind * 2):
        kind = "change" if index % 2 == 0 else "hold"
        items = rng.sample(_ITEMS, 4)
        *rooms, new_room = rng.sample(_PLACES, 5)
        locations = dict(zip(items, rooms))
        numbers = rng.sample(range(1, 10), 2)
        target, other = items[0], items[1]
        crates = {target: numbers[0], other: numbers[1]} if (index // 2) % 2 else {}
        order = rng.sample(items, len(items))

        moved = target if kind == "change" else other
        changed = {**locations, moved: new_room}
        pairs.append(
            FactPair(
                kind=kind,
                original_prompt=_prompt(_records(locations, crates, order), target),
                original_answer=locations[target],
                changed_prompt=_prompt(_records(changed, crates, order), target),
                changed_answer=changed[target],
            )
        )
    return pairs


def read_answer(completion: str) -> str | None:
    """The one room named on the first line, or None when there is none or more than one."""
    text = _THINK.sub("", completion).strip().lower()
    first_line = text.splitlines()[0] if text else ""
    named = {place for place in _PLACES if re.search(rf"\b{place}\b", first_line)}
    return named.pop() if len(named) == 1 else None


def score(scorer: Scorer, pairs: list[FactPair]) -> dict[str, float | int | None]:
    right = {"change": 0, "hold": 0}
    total = {"change": 0, "hold": 0}
    for pair in pairs:
        original = scorer.generate(pair.original_prompt, ANSWER_MAX_NEW_TOKENS)
        changed = scorer.generate(pair.changed_prompt, ANSWER_MAX_NEW_TOKENS)
        total[pair.kind] += 1
        right[pair.kind] += int(
            read_answer(original) == pair.original_answer
            and read_answer(changed) == pair.changed_answer
        )
    return {
        "fact_change_rate": right["change"] / total["change"] if total["change"] else None,
        "fact_hold_rate": right["hold"] / total["hold"] if total["hold"] else None,
        "fact_pairs": len(pairs),
    }
