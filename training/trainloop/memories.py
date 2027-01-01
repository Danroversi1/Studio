"""The cast's Flight 608 memories: python3 -m trainloop.memories, prints totals only.

126 authored episodes for 17 characters. They are study assumptions, not canon. The text is
private: unpack Emergence-Training-608.zip and put its Cast608 folder at private/cast608.
This module is public and holds no memory text.

    recall("johnny", 12, 95, "...")  ->  what Johnny himself could remember at that moment

A character only ever searches their own episodes, and only those already received.
"""

import json
import sys
from functools import lru_cache

from .spec import ROOT, PrivateFilesMissing, RoundError, canonical, sha256

HOME = ROOT / "private" / "cast608"
PINS = ROOT / "lineage" / "cast608.json"
SOURCES = ("memory.py", "finalize.py", "prepared/*.json", "checkpoints/*.json", "*_queries.json", "*_keys.json")


def fingerprints():
    paths = sorted({p for pattern in SOURCES for p in HOME.glob(pattern)})
    return {p.relative_to(HOME).as_posix(): sha256(p.read_bytes()) for p in paths}


@lru_cache(maxsize=1)
def original():
    """The original code, unmodified, after checking that no file changed."""
    if not HOME.is_dir():
        raise PrivateFilesMissing("The cast memories are private and are not in private/cast608")
    if fingerprints() != json.loads(PINS.read_text()):
        raise RoundError("private/cast608 is not the version recorded in lineage/cast608.json")
    sys.dont_write_bytecode = True
    sys.path.insert(0, str(HOME))
    try:
        import finalize
    finally:
        sys.path.remove(str(HOME))
    return finalize, finalize.final_rows()


def snapshot(who, day, beat):
    """One character's memory at one moment, built only from what had reached them."""
    code, rows = original()
    if who not in rows:
        raise RoundError(f"No memories for {who!r}")
    return code.snapshot_records(rows[who], who, (day, beat))


def recall(who, day, beat, query):
    code, _ = original()
    memory = snapshot(who, day, beat)
    episodes = {e["event"]: e for e in memory["episodes"]}
    return [{**episodes[hit["event"]], "similarity": hit["similarity"]}
            for hit in code.lookup(memory, who, (day, beat), query)]


def replay():
    """Rebuild every checkpoint, repeat the first recall test, and look for leaks."""
    code, rows = original()
    same = leaks = 0
    ranks = {}
    for who in rows:
        built = snapshot(who, *code.cutoff(who))
        saved = json.loads((HOME / "checkpoints" / f"{who}.json").read_text())
        same += canonical(built) == canonical(saved)
        for row in rows[who]:
            # Just before an episode is received, it must not be in that character's memory.
            before = snapshot(who, *row["learned"])
            leaks += any(e["owner"] != who or e["learned"] >= row["learned"] for e in before["episodes"])
    answers = {}
    for path in HOME.glob("*_keys.json"):
        if not path.name.startswith("retest"):
            answers.update(json.loads(path.read_text()))
    for path in HOME.glob("*_queries.json"):
        for q in json.loads(path.read_text()):
            who = q["owner"]
            found = [e["event"] for e in recall(who, *code.cutoff(who), q["text"])]
            target = f"{who}.{answers[q['id']]}"
            ranks[q["id"]] = found.index(target) + 1 if target in found else None
    return {
        "characters": len(rows),
        "episodes": sum(map(len, rows.values())),
        "checkpoints_rebuilt_exactly": same,
        "leaks": leaks,
        "questions": len(ranks),
        "found_first": sum(r == 1 for r in ranks.values()),
        "found_in_top_three": sum(r is not None for r in ranks.values()),
    }


if __name__ == "__main__":
    try:
        print(json.dumps(replay(), indent=1))
    except RoundError as error:
        print(f"error: {error}", file=sys.stderr)
        sys.exit(3 if isinstance(error, PrivateFilesMissing) else 2)
