"""Strict one-to-one scoring of claims indexed by receipt ID.

The producer validates registry membership and the clock convention. The
scorer checks schema, then compares the supplied values without normalization,
source substitutions, text overlap, or credit for part of a time interval.
Undefined rates are None so JSON reports distinguish no evidence from zero.
"""
from math import fsum

SLOTS = ("actor", "action", "object", "interval", "polarity", "source")


def _text(value):
    return type(value) is str and bool(value) and value == value.strip()


def _validate(records):
    if type(records) is not dict or not records:
        raise ValueError("Expected a nonempty receipt map")
    for rid, row in records.items():
        if not _text(rid) or type(row) is not dict:
            raise ValueError("Invalid receipt ID or claim record")
        if row.keys() == {"unresolved"}:
            if not _text(row["unresolved"]):
                raise ValueError("Missing rejection reason")
            continue
        if row.keys() != set(SLOTS):
            raise ValueError("Require all six fields or one rejection reason")
        for slot in SLOTS:
            if slot != "interval" and not _text(row[slot]):
                raise ValueError("Expected a nonempty string for " + slot)
        if row["polarity"] not in ("positive", "negative"):
            raise ValueError("Invalid polarity")
        t = row["interval"]
        if (type(t) is not list or len(t) != 4 or
                any(type(x) is not int or x < 0 for x in t) or t[:2] >= t[2:]):
            raise ValueError("Invalid half-open story interval")


def _rate(num, den):
    return num / den if den else None


def _counts(hits, accepted, answerable):
    # A wrong claim on an answerable receipt uses up one prediction and
    # misses one reference. An abstention never uses up a prediction.
    return dict(tp=hits, fp=accepted-hits, fn=answerable-hits,
                precision=_rate(hits, accepted), recall=_rate(hits, answerable),
                f1=_rate(2*hits, accepted+answerable))


def score(gold, predictions):
    """Return exact tuple, slot, and coverage metrics. Use one bucket per reason.

    Each slot has one label per answerable record and one prediction per
    accepted record. Thus for these complete tuples the macro and micro
    rates coincide. Neither is interchangeable with exact tuple recall.
    """
    _validate(gold)
    _validate(predictions)
    if gold.keys() != predictions.keys():
        raise ValueError("Receipt IDs differ")
    n = len(gold)
    truth = {i for i, row in gold.items() if "unresolved" not in row}
    seen = {i for i, row in predictions.items() if "unresolved" not in row}
    paired = truth & seen
    answerable, accepted = len(truth), len(seen)
    withheld, unanswerable = n-accepted, n-answerable
    false_accepts = len(seen-truth)
    exact = _counts(sum(gold[i] == predictions[i] for i in paired), accepted, answerable)
    slots = {k: _counts(sum(gold[i][k] == predictions[i][k] for i in paired),
                        accepted, answerable) for k in SLOTS}
    micro = _counts(sum(m["tp"] for m in slots.values()), accepted*len(SLOTS),
                    answerable*len(SLOTS))
    macro = {}
    for rate in ("precision", "recall", "f1"):
        values = [m[rate] for m in slots.values() if m[rate] is not None]
        macro[rate] = _rate(fsum(values), len(values))

    reasons, reference = {}, {}
    for i in gold:
        if i not in seen:
            reason = predictions[i]["unresolved"]
            bucket = reasons.setdefault(reason, dict(n=0, answerable=0))
            bucket["n"] += 1
            bucket["answerable"] += int(i in truth)
        if i not in truth:
            reason = gold[i]["unresolved"]
            bucket = reference.setdefault(reason, dict(n=0, falseAccepts=0))
            bucket["n"] += 1
            bucket["falseAccepts"] += int(i in seen)
    for b in reasons.values():
        b.update(rate=b["n"]/n, shareOfWithheld=b["n"]/withheld,
                 rateAmongAnswerable=_rate(b["answerable"], answerable))
    for b in reference.values():
        b.update(rate=b["n"]/n, falseAcceptRate=b["falseAccepts"]/b["n"])
    return dict(n=n, answerable=answerable, unanswerable=unanswerable,
                accepted=accepted, coverage=accepted/n,
                answerableCoverage=_rate(len(paired), answerable),
                falseAccepts=false_accepts, falseAcceptRate=_rate(false_accepts, unanswerable),
                withheld=withheld, withheldAnswerable=len(truth-seen),
                unresolved=dict(rate=withheld/n, byReason=reasons, goldByReason=reference),
                exact=exact, slots=slots, micro=micro, macro=macro)
