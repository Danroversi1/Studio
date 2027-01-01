"""Load a round, fingerprint it, and register its pass mark before it runs."""

import hashlib
import json
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OPS = (">=", "<=")
MAX_ROUNDS_PER_HISTORY = 3  # after that, new rounds are being designed around the same draws


class RoundError(Exception):
    """The round cannot run as asked. The message says why."""


class PrivateFilesMissing(RoundError):
    """The round needs files that are kept out of this public repository."""


def canonical(value):
    return json.dumps(value, sort_keys=True, separators=(",", ":"), allow_nan=False)


def sha256(data):
    return hashlib.sha256(data.encode() if isinstance(data, str) else data).hexdigest()


def round_dir(name):
    path = ROOT / "rounds" / name
    if Path(name).name != name or not (path / "round.json").is_file():
        raise RoundError(f"No round named {name!r} in {ROOT / 'rounds'}")
    return path


def load(name):
    spec = json.loads((round_dir(name) / "round.json").read_text())
    for key in ("question", "simulator", "seeds", "smoke_seeds", "arms", "gates"):
        if key not in spec:
            raise RoundError(f"round.json is missing {key!r}")
    if len(set(spec["seeds"])) != len(spec["seeds"]):
        raise RoundError("Seeds repeat")
    if set(spec["seeds"]) & set(spec["smoke_seeds"]):
        raise RoundError("Smoke seeds must not overlap the registered seeds")
    for gate in spec["gates"]:
        if gate["op"] not in OPS:
            raise RoundError(f"Gate {gate['id']}: op must be one of {OPS}")
        for arm in (gate["arm"], gate.get("minus")):
            if arm is not None and arm not in spec["arms"]:
                raise RoundError(f"Gate {gate['id']}: unknown arm {arm!r}")
    if "training" in spec and spec["training"].get("from"):
        parent = f"checkpoints/{spec['training']['from']}.json"
        if parent not in spec["simulator"]["files"]:
            raise RoundError(f"List {parent} in the simulator files, so the starting point is fixed too")
    return spec


def with_value(setting, value):
    """Put a tested value where the round marks it with "VALUE"."""
    return json.loads(json.dumps(setting).replace('"VALUE"', json.dumps(value)))


def check_design(name, spec):
    """Rules for new rounds. Rounds registered before these rules keep their registration."""
    entries = spec.get("sensitivity")
    if not entries:
        raise RoundError(f"{name} needs a sensitivity block: which assumed number could flip its conclusion?")
    gates = {g["id"] for g in spec["gates"]}
    for entry in entries:
        if entry["gate"] not in gates or entry["authored"] not in entry["values"]:
            raise RoundError(f"{name}: each sensitivity entry needs a known gate and must include the authored value")
    used = [
        path.parent.name for path in sorted((ROOT / "rounds").glob("*/registration.json"))
        if path.parent.name != name
        and set(json.loads((path.parent / "round.json").read_text())["seeds"]) & set(spec["seeds"])
    ]
    if len(used) >= MAX_ROUNDS_PER_HISTORY:
        raise RoundError(f"{name} would score histories already used by {', '.join(used)}. Draw fresh ones.")


def fingerprint(spec):
    """Hash the whole round file and every simulator source file it names."""
    files = {}
    for name in spec["simulator"]["files"]:
        path = ROOT / name
        if not path.is_file():
            if name.startswith("private/"):
                raise PrivateFilesMissing(f"This round needs training/{name}, which is not published")
            raise RoundError(f"Simulator file is missing: training/{name}")
        files[name] = sha256(path.read_bytes())
    return {
        "round_sha256": sha256(canonical(spec)),
        "simulator_sha256": files,
        "registration_id": sha256(canonical([spec, files]))[:16],
    }


def register(name):
    path = round_dir(name) / "registration.json"
    current = fingerprint(load(name))
    if path.exists():
        if json.loads(path.read_text()) == current:
            return current
        raise RoundError(
            f"{name} is already registered and has changed since. "
            "Start a new round instead of editing this one."
        )
    check_design(name, load(name))
    path.write_text(json.dumps(current, indent=2) + "\n")
    return current


def check_registered(name, require_commit=True):
    """Refuse to run unless the registration matches and is already in git."""
    path = round_dir(name) / "registration.json"
    if not path.exists():
        raise RoundError(f"{name} has no registration. Run: register {name}")
    saved = json.loads(path.read_text())
    if saved != fingerprint(load(name)):
        raise RoundError(f"{name} changed after it was registered. Start a new round.")
    if require_commit:
        committed = subprocess.run(
            ["git", "show", f"HEAD:./{path.relative_to(ROOT)}"],
            cwd=ROOT, capture_output=True,
        )
        if committed.returncode or committed.stdout != path.read_bytes():
            raise RoundError("Commit the registration before running, so the pass mark comes first.")
    return saved
