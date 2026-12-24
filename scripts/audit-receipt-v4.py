"""Post-hoc citation audit. Reads public outputs only, never changes any setting."""
from pathlib import Path
import sys

sys.path.insert(0,str(Path(__file__).resolve().parent / "recall-v4"))
from inputs import ROOT, PREFIX, SIDES, dump, packet, parse, require, sha, truth

HASH = {"thresholds":"4dc4985b21946b97f1ae641e55891dfd63edb55d324bcc2680e654497bbeff13",
        "results":"82ffede46b3ef55447c516e692364c0265f8fa81627cd8ba25f646951dd106ec"}


def inspect(split):
    file = "thresholds" if split == "calibration" else "results"
    saved = (ROOT / (PREFIX + file + ".json")).read_bytes()
    require(sha(saved)==HASH[file],"Wrong public output")
    traces = parse(saved)[split]["traces"]
    _, labels = packet(split)
    require(set(labels)==set(traces),"Incomplete set")
    hits, possible = dict.fromkeys(SIDES,0), dict.fromkeys(SIDES,0)
    disputes, both, extra, unmatched = [], [], [], []
    scores = []
    for q,row in traces.items():
        expected = truth(labels[q])
        best = row["best"]
        scores.append(row["sideProbabilities"])
        require(all(ref in labels[q] for ref in best.values()),"Invented reference")
        for side in expected:
            possible[side] += 1
            if expected[side] == best.get(side):
                hits[side] += 1
            else:
                unmatched.append([q,side])
        if len(expected)==2:
            disputes.append(q)
            if expected == best:
                both.append(q)
        elif len(set(best.values()))==2:
            extra.append(q)
        # Direct comparison of the four analytic expected losses.
        e,c = scores[-1]
        costs = [e+c, 5-5*e+c+9*e*c, 5+e-5*c+9*e*c, 4-2*(e+c)]
        require(max(abs(a-b) for a,b in zip(costs,row["expectedCosts"]))<0.00002,"Cost mismatch")
        require(row["perception"]["state"]=="unknown" and row["decision"]["side"]=="defer","Check traces")
    return dict(available=possible, correctFirstBySide=hits, missedCitations=unmatched,
                disputes=disputes, bothCorrect=both, otherQuestionsWithTwoCandidates=len(extra),
                maximumSupport=max(e for e,c in scores), maximumDenial=max(c for e,c in scores),
                maximumSum=round(max(map(sum,scores)),6))


if __name__ == "__main__":
    sys.stdout.buffer.write(dump({s:inspect(s) for s in ("calibration","challenge","v3")}))
