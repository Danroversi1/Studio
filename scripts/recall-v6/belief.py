"""Offline illustration of a reader's belief after seeing interpreted receipts.

Call once with the complete as-of evidence for one reader, claim and branch.
Story Time performs access and cutoff checks upstream. Stance is the reader's
interpretation. A retrieval score cannot supply stance, trust or independence.
The prior must precede this evidence, since this function replays the full set.
"""
from math import exp, fsum, isfinite, log, log1p


def _name(x):
    return isinstance(x, str) and bool(x) and x.strip() == x


def _number(x, lo, hi):
    return type(x) in (int, float) and lo <= x <= hi and isfinite(x)


def _probability(p):
    return _number(p, 0, 1) and 0 < p < 1


def _unknown(x):
    return x is None or x == "" or x.casefold() == "unknown"


def _time(value):
    if not isinstance(value, dict) or any(type(value.get(k)) is not int or value[k] < 0
                                          for k in ("day", "beat")):
        raise ValueError("Invalid story time")
    return {"day": value["day"], "beat": value["beat"]}


def _order(r):
    return r["received"]["day"], r["received"]["beat"]


def _citations(observer, claim, evidence):
    rows, seen = [], set()
    for item in evidence:
        if not isinstance(item, dict) or item.get("reader") != observer or item.get("claim", claim) != claim:
            raise ValueError("Wrong reader or claim")
        rid, source, lineage = item.get("id"), item.get("sourceRef"), item.get("lineage")
        if not _name(rid) or rid in seen or not _name(source):
            raise ValueError("Each receipt needs a unique ID and a source reference")
        if lineage is not None and lineage != "" and not _name(lineage):
            raise ValueError("Expected an explicit lineage or unknown")
        if item.get("stance") not in ("support", "denial"):
            raise ValueError("A reader interpretation is required")
        seen.add(rid)
        row = dict(id=rid, sourceRef=source, lineage=lineage, stance=item["stance"],
                   reader=observer, received=_time(item.get("received")))
        if "occurred" in item:
            row["occurred"] = _time(item["occurred"])
            if (row["occurred"]["day"], row["occurred"]["beat"]) > _order(row):
                raise ValueError("The event occurs after the receipt")
        rows.append(row)
    return sorted(rows, key=lambda row: (_order(row), row["id"]))


def _groups(rows):
    # Take the transitive closure of shared source OR shared origin. A bridge
    # through a copied report can link two otherwise disjoint source lists.
    groups = []
    for r in rows:
        keys = {("source", r["sourceRef"]), ("lineage", r["lineage"])}
        members = [r]
        separate = []
        for old, items in groups:
            if keys & old:
                keys.update(old)
                members.extend(items)
            else:
                separate.append((old, items))
        groups = separate + [(keys, members)]
    return [sorted(items, key=lambda row: (_order(row), row["id"])) for _, items in groups]


def _logit(p):
    return log(p) - log1p(-p)


def update(observer, claim, evidence, trust, prior=0.5, commitment=0.0, intuition=0.0):
    """Update a binary belief with symmetric source accuracy conditional on truth.

    The caller supplies verified independent origin groups in lineage and the
    reader's prior source reliabilities in (0,1). Repeated accounts from a
    connected group contribute once via the earliest witness. Opposing copies
    or unresolved simultaneous reliability defer the claim. Commitment and
    intuition are illustrative signed shifts in prior log odds, each in [-1,1].
    The decision describes a belief, never a new observation or a story fact.
    """
    if not _name(observer) or not _name(claim) or not isinstance(evidence, list):
        raise ValueError("Expected a reader, a claim and a list of visible receipts")
    if not _probability(prior) or not all(_number(v, -1, 1) for v in (commitment, intuition)):
        raise ValueError("Invalid prior or signed log-odds shifts")
    if trust is None:
        trust = {}
    if not isinstance(trust, dict) or any(not _name(k) or (p is not None and not _probability(p))
                                          for k, p in trust.items()):
        raise ValueError("Source reliability must be strictly between zero and one or unavailable")

    rows = _citations(observer, claim, evidence)
    terms = dict(priorLogOdds=_logit(prior), commitment=commitment, intuition=intuition, sources=[])
    audit = dict(observer=observer, claim=claim, citations=rows,
                 sawBoth=len({r["stance"] for r in rows}) == 2, prior=prior, terms=terms,
                 posterior=None, logOdds=None, decision="defer")
    if not rows:
        return dict(audit, reason="no_evidence")
    if any(_unknown(r["lineage"]) for r in rows):
        return dict(audit, reason="unknown_lineage")
    if any(_unknown(r["sourceRef"]) for r in rows):
        return dict(audit, reason="unknown_source")

    contributions = []
    for group in _groups(rows):
        if len({r["stance"] for r in group}) != 1:
            return dict(audit, reason="conflicting_dependent_accounts")
        first = group[0]
        weights = {trust.get(r["sourceRef"]) for r in group if _order(r) == _order(first)}
        if None in weights:
            return dict(audit, reason="missing_trust")
        if len(weights) > 1:
            return dict(audit, reason="ambiguous_source_trust")
        p = weights.pop()
        term = _logit(p) * (1 if first["stance"] == "support" else -1)
        contributions.append(dict(receipt=first["id"], sourceRef=first["sourceRef"], reliability=p,
                                  logLikelihoodRatio=term, correlated=[r["id"] for r in group[1:]]))
    terms["sources"] = contributions
    z = fsum([terms["priorLogOdds"], commitment, intuition] +
             [c["logLikelihoodRatio"] for c in contributions])
    if abs(z) <= 1e-12:
        return dict(audit, posterior=0.5, logOdds=z, reason="balanced_odds")
    posterior = 1 / (1 + exp(-z)) if z > 0 else exp(z) / (1 + exp(z))
    return dict(audit, posterior=posterior, logOdds=z, decision="support" if z > 0 else "denial",
                reason="posterior_above_half" if z > 0 else "posterior_below_half")


def interpret(packet, scope, interpretations, trust, prior=0.5, commitment=0., intuition=0.):
    """Use a checked delivery and an independent interpretation of every receipt.

    Authored judgments for this illustration are indexed by receipt ID. They
    cannot replace a receipt, backdate it, or introduce a different source.
    A neutral judgment is explicit. An uncertain reading defers the decision.
    """
    keys = ("reader", "project", "branch", "asOf", "question")
    if any(k not in packet or packet[k] != scope.get(k) for k in keys):
        raise ValueError("Unexpected observation scope")
    cut = _time(scope["asOf"])
    rows = packet["receipts"]
    delivered = {r["id"] for side in ("support", "denial") for r in packet["candidates"][side]}
    if len(rows) != len(delivered) or {r["id"] for r in rows} != delivered or set(interpretations) != delivered:
        raise ValueError("Every delivered record requires one reading")
    evidence = []
    uncertain = False
    for r in rows:
        when = _time(r["received"])
        start = _time(r["occurred"])
        if (r["reader"] != scope["reader"] or
                (start["day"],start["beat"]) > (when["day"],when["beat"]) or
                (when["day"],when["beat"]) >= (cut["day"],cut["beat"])):
            raise ValueError("Unavailable receipt")
        reading = interpretations[r["id"]]
        if set(reading) - {"stance", "lineage"}:
            raise ValueError("Unexpected interpretation field")
        stance = reading.get("stance")
        if stance == "uncertain":
            uncertain = True
        elif stance != "neutral":
            evidence.append(dict(r, stance=stance, lineage=reading.get("lineage")))
    result = update(scope["reader"],scope["question"],evidence,trust,prior,commitment,intuition)
    if uncertain:
        result.update(posterior=None, logOdds=None, decision="defer", reason="uncertain_reading")
    return dict(result, project=scope["project"], branch=scope["branch"], asOf=scope["asOf"],
                readings={k:v.copy() for k,v in interpretations.items()})
