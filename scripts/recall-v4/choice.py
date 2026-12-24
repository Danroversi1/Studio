"""Offline boundary between observed evidence and an illustrative dispute policy.

The caller supplies this observer's prior trust in each visible receipt's source.
The two 0.10 weights are authored assumptions. Positive inputs favor support.
"""
from math import fsum, isfinite


SIDES = {"unknown": set(), "supported": {"support"}, "denied": {"denial"},
         "disputed": {"support", "denial"}}


def _id(value):
    return isinstance(value, str) and bool(value) and value == value.strip()


def _bounded(value, minimum):
    return type(value) in (float, int) and minimum <= value <= 1 and isfinite(value)


def make_event(observer, query_id, state, evidence, scores=None):
    """Copy references only. Verifier scores never supply source trust."""
    if not _id(observer) or not _id(query_id) or not isinstance(state, str) or state not in SIDES:
        raise ValueError("Invalid observer, question or evidence state")
    if (not isinstance(evidence, dict) or set(evidence) != SIDES[state]
            or not all(_id(ref) for ref in evidence.values())
            or len(set(evidence.values())) != len(evidence)):
        raise ValueError("Each observed side needs a distinct receipt")
    return dict(observer=observer, query_id=query_id, state=state,
                evidence=dict(evidence), disputedSeen=state == "disputed")


def choose(event, trust, commitment=0.0, intuition=0.0):
    """Resolve disputes only. Missing trust and tied margins leave both accounts open."""
    if not isinstance(event, dict):
        raise ValueError("Expected a perception event")
    observed = make_event(*(event.get(k) for k in ("observer", "query_id", "state", "evidence")))
    if event.get("disputedSeen") is not observed["disputedSeen"]:
        raise ValueError("Dispute flag disagrees with evidence state")
    if not (_bounded(commitment, -1) and _bounded(intuition, -1)):
        raise ValueError("Policy inputs must be finite and in [-1, 1]")
    if trust is None:
        trust = {}
    if not isinstance(trust, dict) or any(not _id(k) or not _bounded(v, 0) for k, v in trust.items()):
        raise ValueError("Trust must map receipt IDs to finite values in [0, 1]")

    audit = dict(observed, side="defer", reason="not_disputed", contributions={}, margin=None)
    if not observed["disputedSeen"]:
        return audit
    refs = observed["evidence"]
    if any(ref not in trust for ref in refs.values()):
        return dict(audit, reason="missing_trust")
    terms = dict(supportTrust=trust[refs["support"]], denialTrust=-trust[refs["denial"]],
                 commitment=0.10 * commitment, intuition=0.10 * intuition)
    margin = round(fsum(terms.values()), 12)
    side = "support" if margin > 0 else "denial" if margin < 0 else "defer"
    return dict(audit, side=side, reason="net_preference" if margin else "tie",
                contributions=terms, margin=margin)
