"""Offline only. Run from repository root. Key and rankings stay outside Git."""
import sys
from pathlib import Path
from core import (ROOT, PREFIX, ARMS, parse, dump, require, sha, normalized, validate, validate_key,
                  public, rank, report, calibrate)
from models import ASSETS, local

PIN = ROOT / (PREFIX + "pin.json")
LOCK = ROOT / (PREFIX + "thresholds.json")
FILES = [PREFIX+x for x in ("md", "calibration.json", "challenge.json")] + [
    "lib/rehearsal/story-records.ts", "scripts/recall-cases.ts", "scripts/witnessed-hunches.ts",
    "benchmarks/receipt-recall-v1.json", "benchmarks/receipt-recall-v1.results.json",
    "benchmarks/receipt-recall-v1.pin.json", "package-lock.json"
] + ["scripts/recall-v2/"+x for x in ("run.py", "models.py", "core.py", "screen.ts",
                                    "test_protocol.py", "requirements.txt")]


def manifest():
    return dump({"assets": ASSETS, "inputs": {f: sha((ROOT/f).read_bytes()) for f in FILES}})


def excluded():
    legacy = parse((ROOT / "benchmarks/receipt-recall-v1.pin.json").read_bytes())
    require(all(sha((ROOT / path).read_bytes()) == digest for path, digest in legacy["inputs"].items()),
            "Original benchmark changed")
    old, _ = public("regression")
    seen = {normalized(t["text"]) for f in old for field in ("queries", "memories") for t in f[field]}
    for split, size in (("calibration", 16), ("challenge", 8)):
        packets, key = public(split)
        validate_key(packets, key)
        seen = validate(packets, size, seen)
    return seen


def private(path, digest):
    file = Path(path).resolve()
    require(ROOT not in file.parents, "Keep blind files outside the checkout")
    raw = file.read_bytes()
    require(sha(raw) == digest, "Commitment mismatch")
    return parse(raw)


def run(args):
    registration = manifest()
    deny = excluded()
    if args == ["pin"]:
        return registration
    require(PIN.read_bytes() == registration, "Registration changed")
    if len(args) == 2 and args[0] == "calibrate":
        packets, key = public("calibration")
        ranks = rank(packets, *local(args[1]))
        thresholds = calibrate(ranks, key)
        return dump(dict(pin=sha(registration), thresholds=thresholds, calibration=report(ranks, key, thresholds)))
    lock = LOCK.read_bytes()
    settings = parse(lock)
    thresholds = settings["thresholds"]
    require(settings["pin"] == sha(registration) and set(thresholds) == set(ARMS), "Invalid thresholds")
    if len(args) == 2 and args[0] == "exercise":
        models = local(args[1])
        reports = {}
        for split in ("regression", "challenge"):
            packets, key = public(split)
            validate_key(packets, key)
            ranks = rank(packets, *models)
            reports[split] = report(ranks, key, thresholds)
        return dump(dict(lock=sha(lock), **reports))
    if len(args) == 6 and args[0] == "blind-rank":
        _, assets, lock_hash, data_file, data_hash, key_hash = args
        require(sha(lock) == lock_hash and len(key_hash) == 64 and
                all(c in "0123456789abcdef" for c in key_hash), "Unpinned thresholds or answer key")
        packets = private(data_file, data_hash)
        validate(packets, 20, deny)
        return dump(dict(lock=lock_hash, data=data_hash, key=key_hash, ranks=rank(packets, *local(assets))))
    if len(args) == 6 and args[0] == "blind-score":
        _, rank_file, rank_hash, data_file, key_file, lock_hash = args
        saved = private(rank_file, rank_hash)
        require(sha(lock) == lock_hash == saved["lock"], "Changed calibration")
        packets = private(data_file, saved["data"])
        validate(packets, 20, deny)
        key = private(key_file, saved["key"])
        validate_key(packets, key)
        result = report(saved["ranks"], key, thresholds)
        ce = result["metrics"]["reranked"]
        result["meetsPilotGate"] = all(
            ce["acceptedHits"] > result["metrics"][a]["acceptedHits"]
            and ce["falseOnEmpty"] <= result["metrics"][a]["falseOnEmpty"]
            and ce["wrongOnAnswerable"] <= result["metrics"][a]["wrongOnAnswerable"]
            for a in ("lexical", "sentence"))
        return dump(result)
    raise ValueError("Expected pin, calibrate, exercise, blind-rank or blind-score")


if __name__ == "__main__":
    sys.stdout.buffer.write(run(sys.argv[1:]))
