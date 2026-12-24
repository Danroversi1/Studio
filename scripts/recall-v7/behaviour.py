"""Conditional counterfactual checks on the frozen v6 belief update.

Only use already visible synthetic packets. Source origins and readings are
experimental assumptions. Wording invariance here is an interface property
given fixed readings. Any upstream change of delivery must be scored separately.
"""
from copy import deepcopy
from math import isclose
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "recall-v6"))
from belief import interpret

SCOPE = ("reader", "project", "branch", "asOf", "question")
TRUST = {"originalTrust": (.80, .75), "swappedTrust": (.75, .80)}


def _by_id(packet):
    rows = {r["id"]: r for r in packet["receipts"]}
    if len(rows) != len(packet["receipts"]):
        raise ValueError("Duplicate receipt ID")
    return rows


def _readings(rows, yes, no):
    readings = {rid: {"stance": "neutral"} for rid in rows}
    readings[yes] = dict(stance="support", lineage="assumed-independent-A")
    readings[no] = dict(stance="denial", lineage="assumed-independent-B")
    return readings


def compare(packet, support_id, denial_id, reworded_packet):
    """Hold the delivered evidence and explicit readings fixed in a 2 x 2 test."""
    scope = {k: packet[k] for k in SCOPE}
    rows, alt = _by_id(packet), _by_id(reworded_packet)
    cited = {support_id, denial_id}
    if len(cited) != 2 or not cited <= rows.keys() or rows.keys() != alt.keys():
        raise ValueError("Need both distinct receipts and an unchanged delivered set")
    changed = []
    for rid, r in rows.items():
        if any(not isinstance(x.get("text"), str) or not x["text"].strip() for x in (r, alt[rid])):
            raise ValueError("Missing receipt text")
        if dict(alt[rid], text=r["text"]) != r:
            raise ValueError("Receipt metadata changed")
        if r["text"].strip() != alt[rid]["text"].strip():
            changed.append(rid)
    if len(changed) != 1 or changed[0] not in cited:
        raise ValueError("Change the wording of exactly one cited report")
    sources = [rows[rid]["sourceRef"] for rid in (support_id, denial_id)]
    if len(set(sources)) != 2:
        raise ValueError("A trust swap requires distinct sources")
    readings = _readings(rows, support_id, denial_id)

    def evaluations(p):
        # v6 interpret validates the candidate union, both clocks, and scope.
        return {k: interpret(p, scope, readings, dict(zip(sources, trust)))
                for k, trust in TRUST.items()}

    def flips(trials):
        for k, (decision, prob) in zip(TRUST, [("support", 4/7), ("denial", 3/7)]):
            result = trials[k]
            if (not result["sawBoth"] or result["decision"] != decision or
                    {r["id"] for r in result["citations"]} != cited or
                    result["posterior"] is None or not isclose(result["posterior"], prob, rel_tol=1e-12)):
                return False
        return True

    def summary(trials):
        return {k: {field: result[field] for field in ("decision", "posterior", "reason")}
                for k, result in trials.items()}

    original, reworded = evaluations(packet), evaluations(reworded_packet)
    flip = flips(original) and flips(reworded)
    invariant = original == reworded
    return dict(passes=flip and invariant, trustFlip=flip, wordingInvariant=invariant,
                original=summary(original), reworded=summary(reworded), changed=changed[0])


def _example():
    rows = [
        dict(id=rid, sourceRef=src, reader="observer", source="assumption", text=text,
             occurred=dict(day=i, beat=1), received=dict(day=i+1, beat=2))
        for i, (rid, src, text) in enumerate([
            ("a", "desk", "The north gate opened at noon."),
            ("b", "field", "The north gate did not open at noon."),
            ("c", "observer-log", "The wind rose in the afternoon."),
        ], 1)
    ]
    return dict(reader="observer", project="test", branch="synthetic/belief",
                asOf=dict(day=5, beat=1, revision=12, recordedAt="2026-12-24T00:00:00.000001Z"),
                question="Did the north gate open at noon?", receipts=rows,
                candidates={"support": [{"id": "a"}, {"id": "c"}], "denial": [{"id": "b"}]})


def audit():
    """Small sensitivity and failure controls, independent of the retrieval cases."""
    p = _example()
    wording = []
    for i, text in enumerate(("At noon, the north gate opened.", "At noon, the north gate stayed shut.")):
        variant = deepcopy(p)
        variant["receipts"][i]["text"] = text
        wording.append(compare(p, "a", "b", variant))

    scope = {k: p[k] for k in SCOPE}
    readings = _readings(_by_id(p), "a", "b")
    trust = {"desk": .75, "field": .80}
    controls = {}

    def check(name, outcome, reason, probability, **kwargs):
        result = interpret(kwargs.get("packet", p), scope, kwargs.get("readings", readings),
                           kwargs.get("trust", trust), prior=kwargs.get("prior", .5))
        prob = result["posterior"]
        close = prob is probability if prob is None or probability is None else isclose(prob, probability, rel_tol=1e-12)
        ok = result["sawBoth"] and result["decision"] == outcome and result["reason"] == reason and close
        controls[name] = dict(passes=ok, decision=result["decision"], posterior=prob, reason=result["reason"])

    check("tie", "defer", "balanced_odds", .5, trust={"desk": .8, "field": .8})
    check("missingTrust", "defer", "missing_trust", None, trust={"desk": .8})
    check("unknownOrigin", "defer", "unknown_lineage", None,
          readings=dict(readings, b=dict(stance="denial", lineage=None)))
    check("sharedOrigin", "defer", "conflicting_dependent_accounts", None,
          readings=dict(readings, b=dict(stance="denial", lineage=readings["a"]["lineage"])))
    # A stronger prior can outweigh the weaker source in both trust conditions.
    check("priorOriginal", "support", "posterior_above_half", 16/19, prior=.8, trust={"desk": .8, "field": .75})
    check("priorSwapped", "support", "posterior_above_half", 3/4, prior=.8)
    # A repeated source cannot turn 3/7 into a majority. A genuinely independent
    # witness with the same reliability can, under the illustrative assumptions.
    extra = deepcopy(p)
    extra["receipts"][2].update(text=p["receipts"][0]["text"], sourceRef="desk")
    three = dict(readings, c=dict(stance="support", lineage="assumed-independent-C"))
    check("sameSource", "denial", "posterior_below_half", 3/7, packet=extra, readings=three)
    extra["receipts"][2]["sourceRef"] = "observer-log"
    check("independentSource", "support", "posterior_above_half", 9/13, packet=extra, readings=three,
          trust={**trust, "observer-log": .75})
    tests = wording + list(controls.values())
    n = sum(item["passes"] for item in tests)
    return dict(passes=n == len(tests), passed=n, checks=len(tests), wording=wording, controls=controls,
                condition="Synthetic receipts with fixed explicit readings and assumed origins.")
