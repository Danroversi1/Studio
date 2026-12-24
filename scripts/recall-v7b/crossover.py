"""Assignment crossover. Matched labels differ in links between terms, never bag counts."""
from collections import Counter
from itertools import product
import json
from random import Random
import re
from normalize import original
from worlds import ROOT,NAMES,DAYS,KINDS

AXES=("actor_day","actor_object","actor_recipient","actor_time","room_day")
IDENTITY=(0,1,2,3)
CROSS=(0,2,3,1)
OTHER=(0,3,1,2)
SWAP=(1,0,2,3)


def permutations(kind,mirror):
    positive=IDENTITY if kind=="support" else CROSS
    negative=IDENTITY if kind=="denial" else OTHER
    def switch(p):
        return [SWAP[p[SWAP[j]]] for j in range(4)] if mirror else list(p)
    return switch(positive),switch(negative)


def generate():
    templates=json.loads((ROOT/"benchmarks/receipt-recall-v6.templates.json").read_text())
    rng=Random(74119)
    packets,key,edits=[],{},{}
    for f,t in enumerate(templates):
        people=[NAMES[(f+j)%16] for j in range(8)]
        days=[DAYS[(f+j)%7] for j in range(5)]
        hours=[str(10+j)+":30" for j in range(4)]
        room=101+2*f
        objects=["the "+word+" "+("case","valve","cable","camera")[f%4]
                 for word in ("blue","red","white","gray")]
        for axis,kind in product(AXES,KINDS):
            single=axis in ("actor_time","room_day")
            offset=AXES.index(axis)+KINDS.index(kind)
            flip=[((f>>j)+offset)%2 for j in range(3)]
            def render(i,j,channel,alternate):
                subject=people[i]
                day=days[j] if axis in ("actor_day","room_day") else days[0]
                time=hours[j] if axis=="actor_time" else hours[0]
                if single:
                    value=room+int(channel=="denial")
                    stem=f"{subject} was in room {value} at {time}"
                    if channel=="question":
                        return f"Was {subject} in room {room} at {time} on {day}?"
                    return f"On {day}, {stem}." if alternate else f"{stem} on {day}."
                if axis=="actor_day":
                    verb,past,alias,thing=t["verb"],t["past"],t["alias"],t["object"]
                elif axis=="actor_recipient":
                    verb,past,alias,thing="show","showed","showed","the photograph to "+people[j+4]
                else:
                    verb,past,alias,thing="inspect","inspected","examined",objects[j]
                if channel=="question":
                    return f"Did {subject} {verb} {thing} on {day}?"
                if channel=="denial":
                    if alternate:
                        return f"At no point on {day} did {subject} {verb} {thing}."
                    return f"{subject} did not {verb} {thing} on {day}."
                return (f"On {day}, {subject} {alias} {thing}." if alternate else
                        f"{subject} {past} {thing} on {day}.")
            fixed=[]
            for j in range(4):
                if axis=="actor_day":
                    fixed.append(f"{people[j]} {t['past']} {t['other']} on {days[j]}.")
                elif axis=="actor_object":
                    fixed.append(f"{people[j]} inspected the spare lock on {days[0]}.")
                elif axis=="actor_recipient":
                    fixed.append(f"{people[j+4]} showed the photograph to {people[j]} on {days[0]}.")
                else:
                    fixed.append(f"{people[j]} was in room {room+1} at {hours[j]} on {days[4]}.")
            bag=None
            for mirror in (0,1):
                mapping=permutations(kind,mirror)
                reports={(i,side):render(i,j,side,flip[h]) for h,side in enumerate(("support","denial"))
                         for i,j in enumerate(mapping[h])}
                lines=list(reports.values())+fixed
                if len(set(lines))!=12:
                    raise ValueError("Duplicate report")
                current=Counter(re.findall("[a-z0-9]+"," ".join(lines).lower()))
                if bag is not None and current!=bag:
                    raise ValueError("Unmatched archive counts")
                bag=current
                rng.shuffle(lines)
                for target in (0,1):
                    uid=f"x{rng.getrandbits(72):018x}"
                    query=render(target,target,"question",False)
                    refs={s:uid+"-"+str(lines.index(reports[target,s]))
                          for h,s in enumerate(("support","denial")) if mapping[h][target]==target}
                    if (len(refs)==2)!=(target==mirror) or (target!=mirror and
                            set(refs)!=({kind} if kind!="empty" else set())):
                        raise ValueError("Bad crossover assignment")
                    key[uid]=dict(frame=f,axis=axis,control=kind,mode="exclusive" if single else "polarity",
                                  refs=refs,label=int(target==mirror))
                    packets.append(dict(id=uid,question=query,words=lines))
                    if target==mirror:
                        h=flip[2]
                        side=("support","denial")[h]
                        old=reports[target,side]
                        new=render(target,target,side,1-flip[h])
                        edits[uid]=dict(id=uid,question=query,words=[new if x==old else x for x in lines])
    rng.shuffle(packets)
    if len(packets)!=1920 or len(key)!=1920 or len(edits)!=960:
        raise ValueError("Unexpected size")
    return packets,key,edits
