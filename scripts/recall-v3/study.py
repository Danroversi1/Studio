"""Separate the labelled evaluation from intake and scoring. Public fixtures only."""
from collections import Counter
from itertools import product
from pathlib import Path
from random import Random
import sys

from engine import HERE, ROOT, LABELS, hypothesis, local, predict, shortlist
from core import dump, parse, public, require, screen, sha, validate
from risk import curve, area, decimal

BASE = "benchmarks/receipt-recall-v3."
PIN = ROOT / (BASE+"pin.json")
LOCK = ROOT / (BASE+"thresholds.json")
E, C, N = "entailment", "contradiction", "neutral"
STATUS = {(): "unknown", (E,): "supported", (C,): "denied", (E, C): "conflict"}
ARMS = {"sentence": (False, 5), "top3": (False, 3), "all": (False, 5),
        "slots3": (True, 3), "slotsAll": (True, 5)}


def packetize(split):
    require(split in ("calibration", "challenge"), "Public data only")
    rows = parse((ROOT / (BASE + split + ".json")).read_bytes())
    require(len(rows) == 12 and {(r["type"], r["overlap"]) for r in rows} ==
            set(product(["event", "time", "source", "negation"], ["less", "similar", "more"])), "Design changed")
    packets, labels = [], {}
    rng = Random("v3/"+split)
    for i, row in enumerate(rows):
        order, questions = list(range(5)), [0, 1]
        rng.shuffle(order)
        rng.shuffle(questions)
        f = {"id": str(i), "queries": [],
             "memories": [{"id": f"m{j}", "text": row["memories"][k]} for j, k in enumerate(order)]}
        for j, k in enumerate(questions):
            qid = f"q{i}_{j}"
            f["queries"].append({"id": qid, "text": row["queries"][k]})
            pair = row["labels"][k]
            require(len(pair) == 5 and set(pair) <= set(LABELS) and pair.count(E) == 1-k and pair.count(C) <= 1
                    and (k or pair[0] == E), "Bad evidence labels")
            labels[qid] = {f"m{m}": pair[pos] for m, pos in enumerate(order)}
        packets.append(f)
    return packets, labels


def targets(labels, sign):
    return {q: next((mid for mid, value in pairs.items() if value == sign), None) for q, pairs in labels.items()}


def truth(key):
    return STATUS[tuple(s for s in (E,C) if s in key.values())]


def audit_design():
    seen = set()
    for legacy in ("regression", "challenge", "calibration"):
        packets, _ = public(legacy)
        for f in packets:
            for item in f["queries"]+f["memories"]:
                seen.add(item["text"].casefold())
    for split in ("calibration", "challenge"):
        packets, key = packetize(split)
        seen = validate(packets, 12, seen)
        require(Counter(truth(k) for k in key.values()) == {s: 6 for s in STATUS.values()}, "Unbalanced labels")
        raw = parse((ROOT / (BASE + split + ".json")).read_bytes())
        for row in screen(packets):
            hypothesis(row["text"])
            gold = targets(key, E)[row["id"]]
            if gold is None:
                continue
            scores = {x["id"]: x["lexical"] for x in row["memories"]}
            delta = scores.pop(gold) - max(scores.values())
            bucket = "less" if delta < -.04 else "more" if delta > .04 else "similar"
            i = int(row["id"][1:].split("_")[0])
            require(raw[i]["overlap"] == bucket, f"{split} family {i+1} expected {bucket}: {delta}")


def manifest():
    audit_design()
    prior = "benchmarks/receipt-recall-v2.pin.json"
    raw = (ROOT / prior).read_bytes()
    require(sha(raw) == "090f35ada05eb287f02b1b92e332e7702676fd2f1758652a02101e9630bac483", "Old pin changed")
    require(all(sha((ROOT / p).read_bytes()) == h for p,h in parse(raw)["inputs"].items()), "V2 changed")
    paths = [prior, "scripts/recall-v2/risk.py", "benchmarks/receipt-recall-v2.addendum.md"]
    paths += [BASE + s for s in ["md", "calibration.json", "challenge.json"]]
    paths += [str(p.relative_to(ROOT)) for p in HERE.iterdir() if p.suffix in {".py", ".ts", ".json", ".txt"}]
    return dump({path:sha((ROOT/path).read_bytes()) for path in paths})


def recall(ranks, key, filtered):
    wanted = [(q, v) for q,v in key.items() if v is not None]
    return dict(total=len(wanted), hits=[sum(any(r["id"] == v for r in shortlist(ranks[q], filtered, k))
                                           for q,v in wanted) for k in (1,3,5)])


def ranking(ranks, arm, sign):
    filtered, size = ARMS[arm]
    def score(r):
        return r["cosine"] if arm == "sentence" else r["nli"][sign]
    return {q: {arm: sorted([(r["id"], score(r)) for r in shortlist(rows, filtered, size)],
                            key=lambda a: (-a[1], a[0]))} for q, rows in ranks.items()}


def select(points, arm):
    # Require a strict majority for NLI, so one receipt cannot vote on both sides.
    eligible = [p for p in points if p.returned and (arm == "sentence" or p.cutoff > .5)
                and 10*(p.false+p.wrong) <= p.returned]
    return max(eligible, key=lambda p:p.returned).cutoff if eligible else None


def side(ranks, arm, sign, labels, settings):
    scores = ranking(ranks, arm, sign)
    key = targets(labels, sign)
    points = curve(scores, key, arm)
    cutoff = select(points, arm) if settings is None else settings[arm][sign]
    chosen = {q: r[arm][0][0] if cutoff is not None and r[arm] and r[arm][0][1] >= cutoff else None
              for q,r in scores.items()}
    sent = sum(mid is not None for mid in chosen.values())
    hits = sum(mid is not None and mid == key[q] for q,mid in chosen.items())
    end = points[-1].returned
    summary = dict(cutoff=cutoff, returned=sent, correct=hits, errors=sent-hits,
                   rawFirst=points[-1].correct, possible=end, questions=len(key),
                   attainedArea=decimal(area(points, len(key), end)),
                   curve=[[p.cutoff, p.returned, p.wrong, p.false] for p in points])
    return chosen, summary


def joint(evidence, labels):
    confusion = {a:{b:0 for b in STATUS.values()} for a in STATUS.values()}
    wrong, missed = [], []
    sent = 0
    for q, key in labels.items():
        asked = {s: evidence[s][q] for s in (E,C) if evidence[s][q] is not None}
        actual = truth(key)
        reported = STATUS[tuple(asked)]
        confusion[actual][reported] += 1
        if asked:
            sent += 1
            if actual != reported or any(key[m] != s for s,m in asked.items()):
                wrong.append(q)
        if actual == "conflict" and reported != "conflict":
            missed.append(q)
    gate = sent * 2 >= len(labels) and len(wrong)*10 <= sent and not missed
    return dict(confusion=confusion, returned=sent, incorrect=wrong, missedConflicts=missed, clearsGate=gate)


def evaluate(ranks, labels, settings):
    pair = {s: {t:0 for t in LABELS} for s in LABELS}
    excluded = Counter()
    for q, rows in ranks.items():
        for r in rows:
            actual = labels[q][r["id"]]
            pair[actual][max(LABELS, key=r["nli"].get)] += 1
            if r["excluded"]:
                excluded[actual] += 1
    summary = {"pairs": pair, "excluded": dict(excluded), "visibilityErrors": 0, "arms": {},
               "retrieval": {s: [recall(ranks, targets(labels, s), f) for f in (False,True)] for s in (E,C)}}
    for arm in ARMS:
        votes, metrics = {}, {}
        for sign in ([E] if arm == "sentence" else [E,C]):
            votes[sign], metrics[sign] = side(ranks, arm, sign, labels, settings)
        if arm != "sentence":
            metrics["joint"] = joint(votes, labels)
        summary["arms"][arm] = metrics
    return summary


def run(args):
    pin = manifest()
    if args == ["pin"]:
        return pin
    require(pin == PIN.read_bytes(), "Registration changed")
    require(len(args) in (2,3), "Wrong arguments")
    folder = Path(args[1]).resolve()
    if args[0] == "calibrate" and len(args) == 2:
        packets, key = packetize("calibration")
        scores = evaluate(predict(packets, folder, local(folder)), key, None)
        thresholds = {a:{s:m["cutoff"] for s,m in arm.items() if s in (E,C)} for a,arm in scores["arms"].items()}
        return dump(dict(pin=sha(pin), settings=thresholds, calibration=scores))
    require(args[0] == "exercise" and len(args)==3, "Only public replay available")
    lock = LOCK.read_bytes()
    require(sha(lock) == args[2] and parse(lock)["pin"] == sha(pin), "Lock mismatch")
    frozen = parse(lock)
    models = local(folder)
    packets, key = packetize("challenge")
    ranks = predict(packets, folder, models)
    scores = evaluate(ranks, key, frozen["settings"])
    for arm in ARMS:
        if arm != "sentence":
            scores["arms"][arm]["bothGates"] = all(d["arms"][arm]["joint"]["clearsGate"]
                                                    for d in (scores, frozen["calibration"]))
    old = {}
    for split in ("regression", "challenge", "calibration"):
        packets, gold = public(split)
        r = predict(packets, folder, models, legacy=True)
        old[split] = [recall(r, gold, f) for f in (False, True)]
    return dump(dict(lock=sha(lock), challenge=scores, legacyRetrieval=old, publicPredictions=ranks))


if __name__ == "__main__":
    sys.stdout.buffer.write(run(sys.argv[1:]))
