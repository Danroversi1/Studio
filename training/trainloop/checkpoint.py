"""Saved learning that remembers which histories it was trained on.

A checkpoint can feed later rounds. Its training histories, and those of every checkpoint
it grew from, travel with it. A round that would be scored on any of them is refused.
"""

import json

from . import spec as rounds
from .simulate import offline_module
from .spec import RoundError


def path_for(name):
    return rounds.ROOT / "checkpoints" / f"{name}.json"


def digest(body):
    return rounds.sha256(rounds.canonical({k: v for k, v in body.items() if k != "sha256"}))


def load(name):
    path = path_for(name)
    if not path.is_file():
        raise RoundError(f"No checkpoint named {name!r}. Run its round first.")
    body = json.loads(path.read_text())
    if body["sha256"] != digest(body):
        raise RoundError(f"Checkpoint {name!r} was edited after it was saved")
    return body


def check_held_out(name, trained_on, scored_on):
    seen = sorted(set(trained_on) & set(scored_on))
    if seen:
        raise RoundError(
            f"{name} would be scored on {len(seen)} histories it was trained on, starting with {seen[0]}"
        )


def prepare(name, spec):
    """Train the round's starting state, or return None when it has no training block."""
    plan = spec.get("training")
    if not plan:
        return None
    parent = load(plan["from"]) if plan.get("from") else None
    seen = sorted(set(plan["seeds"]) | set(parent["trained_on"] if parent else ()))
    check_held_out(name, seen, spec["seeds"])
    with offline_module(spec["simulator"]) as simulator:
        state = simulator.train(plan.get("params", {}), plan["seeds"], parent and parent["state"])
    body = {
        "round": name,
        "parent": parent and {"name": plan["from"], "sha256": parent["sha256"]},
        "trained_on": seen,
        "state": json.loads(rounds.canonical(state)),
    }
    return {**body, "sha256": digest(body)}


def save(name, body):
    path = path_for(name)
    path.parent.mkdir(exist_ok=True)
    path.write_text(rounds.canonical(body) + "\n")
