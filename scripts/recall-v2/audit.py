"""Post-hoc diagnostics only. Cannot choose thresholds or consume blind data."""
import sys
from core import ROOT, PREFIX, parse, dump, sha, require, public, rank, report, screen, ARMS
from models import local
from run import PIN, LOCK, manifest


def audit(split, models, saved, thresholds):
    packets, key = public(split)
    ranks = rank(packets, *models)
    require(report(ranks, key, thresholds) == saved, "Changed primary scores")
    rows = screen(packets)
    # Check rotation against the original first passage without reusing the generator.
    file = "benchmarks/receipt-recall-v1.json" if split == "regression" else PREFIX + split + ".json"
    answers = parse((ROOT / file).read_bytes())
    correct = [q for q in key if key[q] is not None]
    longer = overlap = ties = 0
    for i, q in enumerate(correct):
        memories = rows[2*i]["memories"]
        require(q == rows[2*i]["id"] and answers[i][0] == rows[2*i]["text"], "Wrong question")
        gold, = [m for m in memories if m["id"] == key[q]]
        require(gold["text"] == answers[i][1], "Wrong evidence label")
        decoys = [m for m in memories if m["id"] != key[q]]
        margin = len(gold["text"].split()) - max(len(m["text"].split()) for m in decoys)
        longer += int(margin > 0)
        ties += int(margin == 0)
        overlap += int(max(m["lexical"] for m in decoys) > gold["lexical"])

    def outcome(choice):
        return [q for q in correct if ranks[q][choice] and ranks[q][choice][0][0] == key[q]]

    # Does a cutoff exist that returns a correct item without any false
    # returns on empty questions? This is descriptive, never a replacement cutoff.
    best = {}
    for arm in ARMS:
        good = outcome(arm)
        if not good:
            best[arm] = None
            continue
        score = max(ranks[q][arm][0][1] for q in good)
        empty = sum(1 for q in key if key[q] is None and ranks[q][arm] and ranks[q][arm][0][1] >= score)
        best[arm] = dict(highestCorrectScore=score, emptyAtOrAbove=empty)
    return dict(families=len(correct), strictlyLongest=longer, tiedLongest=ties,
                decoyHasMoreOverlap=overlap, highestCorrect=best)


if __name__ == "__main__":
    require(manifest() == PIN.read_bytes(), "Registration mismatch")
    lock = parse(LOCK.read_bytes())
    prior = parse((ROOT / (PREFIX+"results.json")).read_bytes())
    require(prior["lock"] == sha(LOCK.read_bytes()) and lock["pin"] == sha(PIN.read_bytes()), "Lock mismatch")
    scores = {"calibration": lock["calibration"], "regression": prior["regression"], "challenge": prior["challenge"]}
    models = local(sys.argv[1])
    sys.stdout.buffer.write(dump({s: audit(s, models, result, lock["thresholds"]) for s, result in scores.items()}))
