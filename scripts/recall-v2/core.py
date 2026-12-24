"""Model-independent inputs, ranking and evaluation. No answers enter rank()."""
import hashlib
import json
import math
import re
import subprocess
import unicodedata
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
PREFIX = "benchmarks/receipt-recall-v2."
ARMS = ("lexical", "sentence", "reranked")


def require(condition, message):
    if not condition:
        raise ValueError(message)


def parse(raw):
    def unique(items):
        obj = dict(items)
        require(len(items) == len(obj), "Duplicate JSON field")
        return obj
    return json.loads(raw, object_pairs_hook=unique)


def dump(obj):
    return (json.dumps(obj, sort_keys=True, indent=2, allow_nan=False) + "\n").encode()


def sha(raw):
    return hashlib.sha256(raw).hexdigest()


def normalized(s):
    return " ".join(unicodedata.normalize("NFKC", s).casefold().split())


def validate(packets, size, exclude=()):
    require(type(packets) is list and len(packets) == size, "Unexpected family count")
    families, questions, seen = set(), set(), set(exclude)

    def check_id(identifier, ids):
        require(type(identifier) is str and re.fullmatch("[a-zA-Z0-9_-]{1,24}", identifier)
                and identifier not in ids, "Bad or repeated ID")
        ids.add(identifier)

    for family in packets:
        require(type(family) is dict and set(family) == {"id", "queries", "memories"}, "Unexpected family fields")
        check_id(family["id"], families)
        for key, count, ids in [("queries", 2, questions), ("memories", 5, set())]:
            group = family[key]
            require(type(group) is list and len(group) == count, "Expected 5 memories and 2 questions")
            for row in group:
                require(type(row) is dict and set(row) == {"id", "text"}, "Unexpected entry fields")
                check_id(row["id"], ids)
                text = row["text"]
                require(type(text) is str and 1 <= len(text) <= 480 and text.strip() == text, "Bad text")
                value = normalized(text)
                require(value not in seen, "Repeated input or split overlap")
                seen.add(value)
    return seen


def public(split):
    old = split == "regression"
    filename = "benchmarks/receipt-recall-v1.json" if old else PREFIX + split + ".json"
    packets, key = [], {}
    for i, row in enumerate(parse((ROOT / filename).read_bytes())):
        question, *choices, empty = row
        if old:
            choices += ["The gardener planted onions in a clay pot.", "A musician repaired a broken violin.",
                        "Fresh bread cooled beside the window."]
        require(len(choices) == 5, "Unexpected passage count")
        # Reproduce v1's rotation. No answer position or importance feature enters a score.
        memories = [{"id": f"m{slot}", "text": choices[(slot-i) % 5]} for slot in range(5)]
        queries = [{"id": f"q{i}_{j}", "text": text} for j, text in enumerate((question, empty))]
        packets.append({"id": str(i+1), "queries": queries, "memories": memories})
        key[queries[0]["id"]] = f"m{i % 5}"
        key[queries[1]["id"]] = None
    return packets, key


def validate_key(packets, key):
    require(type(key) is dict and set(key) == {q["id"] for f in packets for q in f["queries"]}, "Bad answer key")
    for f in packets:
        targets = [key[q["id"]] for q in f["queries"]]
        require(targets.count(None) == 1 and all(t is None or t in [m["id"] for m in f["memories"]]
                                                for t in targets), "Expected one answer per family")


def screen(packets):
    proc = subprocess.run(["node", "--import", "tsx", "scripts/recall-v2/screen.ts"],
                          cwd=ROOT, input=dump(packets), capture_output=True)
    require(proc.returncode == 0, "Story Time projection failed")
    rows = parse(proc.stdout)
    expected = [(q, family["memories"]) for family in packets for q in family["queries"]]
    require(len(rows) == len(expected), "Missing query")
    for row, (query, allowed) in zip(rows, expected):
        require(row["id"] == query["id"] and row["text"] == query["text"] and
                [(m["id"], m["text"]) for m in row["memories"]] == [(m["id"], m["text"]) for m in allowed],
                "Leaked, omitted or altered memory")
    return rows


def rank(packets, vector, pair):
    def ordered(scores):
        require(all(math.isfinite(v) for v in scores.values()), "Invalid score")
        return sorted([(mid, round(s, 6)) for mid, s in scores.items()], key=lambda t: (-t[1], t[0]))[:3]
    rankings = {}
    for row in screen(packets):
        q = row["text"]
        qv = vector(q)
        words = {m["id"]: m["text"] for m in row["memories"]}
        lexical = ordered({m["id"]: m["lexical"] for m in row["memories"] if m["lexical"] > 0})
        sentence = ordered({mid: float(qv @ vector(s)) for mid, s in words.items()})
        reranked = ordered({mid: pair(q, words[mid]) for mid, _ in sentence})
        require({x[0] for x in sentence} == {x[0] for x in reranked}, "Changed shortlist")
        rankings[row["id"]] = dict(zip(ARMS, (lexical, sentence, reranked)))
    return rankings


def stats(ranks, key, arm, cutoff):
    require(set(ranks) == set(key), "Incomplete predictions")
    n = sum(x is not None for x in key.values())
    nulls = len(key)-n
    hits = errors = skips = false_returns = first = top3 = 0
    for q, answer in key.items():
        rows = ranks[q][arm]
        accepted = bool(rows and cutoff is not None and rows[0][1] >= cutoff)
        if answer is None:
            false_returns += int(accepted)
            continue
        top3 += int(answer in [x[0] for x in rows])
        correct = bool(rows and rows[0][0] == answer)
        first += int(correct)
        hits += int(accepted and correct)
        errors += int(accepted and not correct)
        skips += int(not accepted)
    returned = hits + errors + false_returns
    return dict(answerable=n, empty=nulls, rawAt1=first, rawAt3=top3, acceptedHits=hits,
                wrongOnAnswerable=errors, skippedAnswerable=skips, falseOnEmpty=false_returns,
                skippedEmpty=nulls-false_returns, precision=round(hits/returned, 4) if returned else None)


def calibrate(ranks, key):
    result = {}
    for arm in ARMS:
        options = {r[arm][0][1] for r in ranks.values() if r[arm]} | {None}
        def objective(c):
            s = stats(ranks, key, arm, c)
            return (s["acceptedHits"]+s["skippedEmpty"], -s["falseOnEmpty"], -s["wrongOnAnswerable"],
                    math.inf if c is None else c)
        result[arm] = max(options, key=objective)
    return result


def report(ranks, key, thresholds):
    result = {a: stats(ranks, key, a, thresholds[a]) for a in ARMS}
    gains, losses, misses = [], [], []
    for q, target in key.items():
        if target is None:
            continue
        b, c = ranks[q]["sentence"], ranks[q]["reranked"]
        require({x[0] for x in b} == {x[0] for x in c}, "Shortlist mismatch")
        if target not in [t[0] for t in b]:
            misses.append(q)
        elif target == b[0][0] != c[0][0]:
            losses.append(q)
        elif target == c[0][0] != b[0][0]:
            gains.append(q)
    return dict(metrics=result, rawRescues=sorted(gains), rawRegressions=sorted(losses),
                shortlistMisses=sorted(misses), visibilityErrors=0)
