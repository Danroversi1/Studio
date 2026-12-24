"""Controlled, paired questions. Fixture labels are used only by the evaluator."""
import json
from pathlib import Path
from random import Random
from itertools import product

ROOT = Path(__file__).resolve().parents[2]
NAMES = 'Ari Bea Cora Dania Elias Fern Gia Hari Ines Jules Kato Luna Mara Nate Omar Pia'.split()
DAYS = 'Monday Tuesday Wednesday Thursday Friday Saturday Sunday'.split()
AXES = ("actor","day","object","role","room_actor","room_day","room_time")
KINDS = ("support","denial","empty")


def generate():
    definitions = json.loads((ROOT/"benchmarks/receipt-recall-v6.templates.json").read_text())
    rng = Random(72419)
    packets, gold, rewrites = [], {}, {}
    archives=set()
    for f,t in enumerate(definitions):
        a,b,c,d = [NAMES[(f+j)%16] for j in (0,3,7,9)]
        x,y,z = [DAYS[(f+j)%7] for j in (0,2,5)]
        obj,other = t["object"],t["other"]
        room = 101+4*f
        time = f"{9+f%6:02}:00"
        later = f"{10+f%6:02}:00"
        refs = ((a,x,obj,b,time),(b,x,obj,a,time),(a,y,obj,b,time),
                (a,x,other,b,time),(a,x,obj,b,later))
        for axis,kind,reverse in product(AXES,KINDS,(0,1)):
            # For a location, the disputed alternative is another room at one
            # instant. The matched control differs in person, day or time.
            secondary = dict(actor=1,day=2,object=3,role=1,room_actor=1,room_day=2,room_time=4)[axis]
            loc = axis.startswith("room_")
            def render(target):
                who,day,thing,to,when = refs[target]
                if loc:
                    phrase = f"in room {room} at {when} on {day}"
                    return (f"Was {who} {phrase}?",f"{who} was {phrase}.",
                            f"{who} was in room {room+1} at {when} on {day}.",
                            f"On {day}, {who} was in room {room} at {when}.",
                            f"At {when} on {day}, {who} was in room {room+1}.")
                if axis=="role":
                    return (f"Did {who} show {thing} to {to} on {day}?",
                            f"{who} showed {thing} to {to} on {day}.",
                            f"{who} did not show {thing} to {to} on {day}.",
                            f"On {day}, {who} showed {thing} to {to}.",
                            f"At no point on {day} did {who} show {thing} to {to}.")
                return (f"Did {who} {t['verb']} {thing} on {day}?",
                        f"{who} {t['past']} {thing} on {day}.",
                        f"{who} did not {t['verb']} {thing} on {day}.",
                        f"On {day}, {who} {t['alias']} {thing}.",
                        f"The claim that {who} {t['past']} {thing} on {day} is false.")
            left,right = (render(i) for i in (0,secondary)[::1-2*reverse])
            # A control with only a denial of a location uses an explicit
            # negative, so two other rooms never imply a second dispute.
            base=AXES.index(axis)+KINDS.index(kind)+reverse
            sbit,nbit,cbit,side=[((f>>j)+base)%2 for j in range(4)]
            lines = [left[1+2*sbit],left[2+2*nbit]]
            if kind=="support":
                lines.append(right[1+2*cbit])
            if kind=="denial":
                lines.append(right[1+2*cbit].replace(" was "," was not ") if loc else right[2+2*cbit])
            # All archives contain an irrelevant contradiction, a hedge,
            # closely matched reports and compatible simultaneous claims.
            distractors=[
                f"{c} {t['past']} {obj} on {x}.",
                f"{c} did not {t['verb']} {obj} on {x}.",
                f"{a} {t['past']} {obj} on {z}.",
                f"{a} {t['past']} {other} on {z}.",
                f"{b} showed {obj} to {a} on {z}.",
                f"{a} showed {obj} to {b} on {z}.",
                f"{c} was in room {room} at {time} on {x}.",
                f"{a} was in room {room+1} at {time} on {z}.",
                f"Someone wondered whether {a} {t['past']} {obj} on {x}.",
                f"{d} was in room {room+2} at {later} on {y}.",
                f"{b} {t['past']} {other} on {z}.",
                f"{c} showed {other} to {b} on {y}.",
                f"{a} was in room {room+1} at {later} on {z}.",
                f"{d} {t['past']} {obj} on {x}."]
            mandatory = distractors[:4]+[distractors[8]]
            options = distractors[4:8]+distractors[9:]
            for _ in range(100):
                rng.shuffle(options)
                words=lines+mandatory+options[:12-len(lines)-len(mandatory)]
                signature=tuple(sorted(words))
                if signature not in archives:
                    archives.add(signature)
                    break
            else:
                raise ValueError("Too few distinct distractor sets")
            if len(set(words))!=12 or left[0]==right[0]:
                raise ValueError("Duplicate statement or target")
            rng.shuffle(words)
            for positive,query in [(True,left[0]),(False,right[0])]:
                uid=f"w{rng.getrandbits(72):018x}"
                def at(line):
                    return uid+"-"+str(words.index(line))
                key=({"support":at(lines[0]),"denial":at(lines[1])} if positive else
                     {} if kind=="empty" else {kind:at(lines[2])})
                gold[uid]=dict(frame=f,axis=axis,control=kind,mode="exclusive" if loc else "polarity",
                               refs=key,label=int(positive))
                packets.append(dict(id=uid,question=query,words=words))
                if positive:
                    alternate=left[3-2*sbit] if side==0 else left[4-2*nbit]
                    changed=[alternate if s==lines[side] else s for s in words]
                    if sum(a!=b for a,b in zip(words,changed))!=1:
                        raise ValueError("Rewrite did not change one report")
                    rewrites[uid]=dict(id=uid,question=query,words=changed)
    if len({tuple(sorted(x["words"])) for x in packets})!=1344:
        raise ValueError("Duplicate archive")
    if len(gold)!=2688 or len(rewrites)!=1344:
        raise ValueError("Unexpected sample")
    rng.shuffle(packets)
    return packets,gold,rewrites
