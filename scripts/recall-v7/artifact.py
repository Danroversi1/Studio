"""Look for wording shortcuts without aligning reports with each other or a query.

The frame selects the train/test split and the bootstrap cluster. Only normalized
words and within-string word pairs enter the model. Balanced lexical marginals
can make both fitted class models identical, which we report explicitly. Chance
on this probe cannot rule out shortcuts based on order or token interactions.
"""
from collections import Counter
from math import fsum, log
import re
import unicodedata

import numpy as np


def _words(text):
    return re.findall(r"[^\W_]+", unicodedata.normalize("NFKC", text).casefold())


def _features(strings, pairs):
    counts = Counter()
    for s in strings:
        words = _words(s)
        counts.update(words)
        if pairs:
            counts.update(zip(words, words[1:]))
    return counts


def _weights(bags):
    """Equal prior, additive smoothing of one, training vocabulary only."""
    a, b = bags
    vocabulary = a.keys() | b.keys()
    totals = [c.total() + len(vocabulary) for c in bags]
    # Use one ratio so equal probabilities get an exact zero weight.
    return {term: log(((b[term]+1)*totals[0]) / ((a[term]+1)*totals[1]))
            for term in vocabulary}


def _score(rows, draws):
    folds = [[Counter(), Counter()] for _ in range(8)]
    for frame, label, counts in rows:
        folds[frame % 8][label].update(counts)
    # Within each template and true class, track correct and total responses.
    outcomes = np.zeros((32, 2, 2), dtype=np.int64)
    ties = identical = 0
    for test in range(8):
        train = [Counter(), Counter()]
        for i, fold in enumerate(folds):
            if i != test:
                for label in (0, 1):
                    train[label].update(fold[label])
        weights = _weights(train)
        identical += int(not any(weights.values()))
        for frame, label, counts in rows:
            if frame % 8 != test:
                continue
            margin = fsum(n * weights.get(term, 0.) for term, n in counts.items())
            ties += int(margin == 0.)
            outcomes[frame, label] += (int((margin > 0) == label), 1)

    def accuracy(counts):
        return (counts[..., 0] / counts[..., 1]).mean(axis=-1)

    totals = outcomes.sum(axis=0)
    samples = accuracy(outcomes[draws].sum(axis=1))
    return dict(balancedAccuracy=float(accuracy(totals)),
                templateInterval=np.percentile(samples, [2.5, 97.5]).round(6).tolist(),
                hits=int(totals[:, 0].sum()), n=len(rows),
                byClass={k: dict(hits=int(t[0]), n=int(t[1]))
                         for k, t in zip(("control", "dispute"), totals)},
                ties=ties, identicalTrainingModels=identical)


def audit(rows):
    """Label 1 denotes a dispute. All 32 frames must include both classes."""
    rows = list(rows)
    if any(type(r["frame"]) is not int or type(r["label"]) is not int
           or not isinstance(r["question"], str) or not isinstance(r["texts"], list)
           or not r["texts"] or not all(isinstance(t, str) for t in r["texts"])
           for r in rows):
        raise ValueError("Expected integer frames and labels, question and reports")
    if {(r["frame"], r["label"]) for r in rows} != {
            (f, y) for f in range(32) for y in (0, 1)}:
        raise ValueError("Expected 32 templates with both labels per template")
    draws = np.random.default_rng(708).integers(32, size=(2000, 32))

    def run(strings, pairs=True):
        return _score([(r["frame"], r["label"], _features(strings(r), pairs))
                       for r in rows], draws)

    methods = {
        "pooledUnigrams": run(lambda r: [r["question"], *r["texts"]], pairs=False),
        "pooledNgrams": run(lambda r: [r["question"], *r["texts"]]),
        "receiptNgrams": run(lambda r: r["texts"]),
        "questionNgrams": run(lambda r: [r["question"]]),
    }
    # A separate, deliberately contaminated copy gets one consistent class
    # marker each. It never enters the primary audit or the memory layer.
    markers = ("quailprobemarker", "wrenprobemarker")
    control = run(lambda r: [*r["texts"], markers[r["label"]]])
    passed = all(x["balancedAccuracy"] <= .5 for x in methods.values())
    return dict(methods=methods, shortcutControl=control,
                passes=passed and control["balancedAccuracy"] > .90)


def repetition(rows):
    """Fifth shortcut probe. Discard token identities, keep the frequency histogram.
    A bag with three words occurring twice and one occurring five times is
    represented by {2:3, 5:1}. No order, syntax or report boundaries survive.
    """
    features=[]
    for r in rows:
        counts=_features([r["question"],*r["texts"]],False)
        features.append((r["frame"],r["label"],Counter(counts.values())))
    return _score(features,np.random.default_rng(708).integers(32,size=(2000,32)))
