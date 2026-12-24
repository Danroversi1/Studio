"""Generate questions and labelled counterfactuals. Keys never enter retrieval."""
from pathlib import Path
from random import Random
import sys
from itertools import product

HERE = Path(__file__).resolve().parent
sys.path.insert(0,str(HERE.parent / "recall-v4"))
import inputs as v4
from inputs import ROOT, dump, parse, sha, require, engine

PREFIX = "benchmarks/receipt-recall-v6."
NAMES = "Ari Bea Cora Dania Elias Fern Gia Hari Ines Jules Kato Luna Mara Nate Omar Pia".split()
DAYS = "Monday Tuesday Wednesday Thursday Friday Saturday Sunday".split()


def generate():
    templates = parse((ROOT/(PREFIX+"templates.json")).read_bytes())
    require(len(templates)==len({f["verb"] for f in templates})==32, "Template count")
    packets, answers, worlds = [], {}, set()
    rng = Random(61027)
    for i,t in enumerate(templates):
        for a in range(2):
            name = NAMES[(i+5*a)%16]
            peer = NAMES[(i+5*a+7)%16]
            day = DAYS[(i+3*a)%7]
            otherday = DAYS[(i+3*a+2)%7]
            obj,alt = (t["object"],t["other"])[::1-2*a]
            verb, past = t["verb"],t["past"]
            q = f"Did {name} {verb} {obj} on {day}?"
            supports = [f"{name} {past} {obj} on {day}.", f"On {day}, {name} {t['alias']} {obj}."]
            denials = [f"{name} did not {verb} {obj} on {day}.",
                       f"At no point on {day} did {name} {verb} {obj}.",
                       f"The claim that {name} {past} {obj} on {day} is false."]
            adjacent = [(name, obj, otherday), (peer, obj, day), (name, alt, day)]
            distractors = [(f"{who} {past} {what} on {when}.", f"{who} did not {verb} {what} on {when}.")
                           for who,what,when in adjacent]
            hedge = f"Someone wondered whether {name} {past} {obj} on {day}."
            for s,d in product(range(2),range(3)):
                # Always include a pair that disagrees about an adjacent fact.
                axis = (d+s+i)%3
                near = list(distractors[axis])
                neutral = [*near,hedge]
                extra = distractors[(axis+1)%3]
                control = ("support","denial","empty")[(d+2*s+i)%3]
                for kind in ("dispute",control):
                    rows = [(x,None) for x in neutral]
                    rows.append((supports[s],"support") if kind in ("dispute","support") else (extra[0],None))
                    rows.append((denials[d],"denial") if kind in ("dispute","denial") else (extra[1],None))
                    rng.shuffle(rows)
                    signature = q,tuple(sorted(x for x,_ in rows))
                    require(signature not in worlds and len(set(signature[1]))==5, "Duplicate scenario or receipt")
                    worlds.add(signature)
                    uid = f"w{rng.getrandbits(64):016x}"
                    packet = {"id":uid, "question":q, "words":[x for x,_ in rows]}
                    packets.append(packet)
                    answers[uid] = dict(frame=i,kind=kind,axis=("day","actor","object")[axis],
                                        supportForm=s,denialForm=d,
                                        refs={k:f"{uid}-m{j}" for j,(_,k) in enumerate(rows) if k})
    require(len(answers)==768 and len({p["question"] for p in packets})==64,"Wrong fixture size")
    return packets,answers
