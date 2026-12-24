"""Offline private recall. No posterior, belief, behavioural policy or answer key."""
import math
import subprocess
import numpy as np

from fixture import HERE, ROOT, engine, v4, dump, parse, require
from decision import softmax

SIDES = ("support","denial")
TEMPERATURE = 2.65  # Already frozen in v4 on unrelated text.


def project(packets):
    result = subprocess.run(["node","--import","tsx",str(HERE/"observe.ts")],cwd=ROOT,
                            input=dump(packets),stdout=subprocess.PIPE,check=True)
    frames = parse(result.stdout)
    require(len(frames)==len(packets),"Missing observer frame")
    for f,x in zip(frames,packets):
        uid = x["id"]
        expected = {"id":uid,"branch":"v6/"+uid,"project":"test","reader":"observer",
                    "asOf":dict(day=8,beat=2,revision=16,recordedAt="2026-12-24T00:00:00.000001Z"),
                    "receipts":[dict(id=f"{uid}-m{i}",text=t,reader="observer",source="assumption",
                                     sourceRef=f"statement/{uid}/{i}",occurred=dict(day=i+1,beat=1),
                                     received=dict(day=i+2,beat=2)) for i,t in enumerate(x["words"])]}
        require(f==expected,"Unexpected scope, receipt, time, reader or provenance")
    return frames


def content(text):
    return set(v4.WORDS.findall(text.lower())) - v4.STOP - {"did","not","no","never"}


def link(claim,query,text,slots):
    # Soft, fallible evidence of a common event. Use no gold frame fields.
    level,_ = v4.mismatch(claim,query,text,slots)
    anchor = content(claim) - {query.get("action")}
    overlap = len(anchor & content(text))/max(1,len(anchor))
    return level * (.4 + .6*overlap)


def recall(frame,question,features,logits,context=True):
    claim = engine.hypothesis(question)
    table = {}
    for receipt in frame["receipts"]:
        rid,text = receipt["id"],receipt["text"]
        p = softmax(np.asarray(logits(text,claim))/TEMPERATURE)
        a = link(claim,features[claim],text,features[text]) if context else 1.
        row = dict(receipt=receipt, alignment=a, support=float(p[1]),denial=float(p[0]))
        table[rid] = row
    top = {}
    for side in SIDES:
        def strength(rid):
            return table[rid][side]*(.15+.85*table[rid]["alignment"])
        top[side] = [{"id":k,"score":round(strength(k),7)}
                     for k in sorted(table,key=lambda k:(-strength(k),k))[:3]]
    # Showing a candidate does not assert that it is relevant. A comparison
    # is a link between two distinct delivered receipts, never a self-pair.
    links = []
    for a in top["support"]:
        for b in top["denial"]:
            s,d = a["id"],b["id"]
            if s==d:
                continue
            left,right = table[s],table[d]
            similarity = math.sqrt(left["alignment"]*right["alignment"])
            cue = min(left["support"],right["denial"])*similarity
            links.append({"support":s,"denial":d,"sameEvent":round(similarity,7),"cue":round(cue,7)})
    links.sort(key=lambda x:(-x["cue"],x["support"],x["denial"]))
    included = sorted({r["id"] for side in top.values() for r in side})
    return dict(question=question, reader=frame["reader"], project=frame["project"], branch=frame["branch"],
                asOf=frame["asOf"], candidates=top, links=links, receipts=[table[k]["receipt"] for k in included])


def retrieve(packets,folder=None,replay=None):
    frames = project(packets)
    # Only text computations are shared. No memory or source reference can
    # cross between readers. Even a model-free replay must pass visibility.
    texts = sorted({r["text"] for f in frames for r in f["receipts"]})
    claims = sorted({engine.hypothesis(p["question"]) for p in packets})
    pairs = sorted({(r["text"],engine.hypothesis(p["question"]))
                    for f,p in zip(frames,packets) for r in f["receipts"]})
    if replay is None:
        infer = v4.classifier(folder)
        features = dict(zip(texts,engine.slots(folder,texts)))
        features.update(zip(claims,engine.slots(folder,claims)))
        trace = {"features":features,"scores":[[s,q,infer(s,q)] for s,q in pairs]}
    else:
        trace = replay
        features = trace["features"]
        require(set(features)==set(texts+claims),"Replay vocabulary differs")
        require([(s,q) for s,q,_ in trace["scores"]]==pairs,"Replay comparisons differ")
        require(all(len(z)==3 and all(math.isfinite(x) for x in z)
                    for _,_,z in trace["scores"]),"Bad score")
    lookup = {(s,q):z for s,q,z in trace["scores"]}
    def logits(text,claim):
        return lookup[text,claim]
    result = {}
    for frame,case in zip(frames,packets):
        result[case["id"]] = {arm:recall(frame,case["question"],features,logits,flag)
                             for arm,flag in [("plain",False),("context",True)]}
    return result,trace
