"""Offline controlled-language event matching. Never decides which source is right."""
from dataclasses import dataclass
from functools import lru_cache
import json
from pathlib import Path
import re

ROOT=Path(__file__).resolve().parents[2]
# Reuse only the published phrase lexicon. No entity, instance, answer or
# object field in this file is used to parse or classify a specific event.
LEXICON={form:t["verb"] for t in json.loads((ROOT/"benchmarks/receipt-recall-v6.templates.json").read_text())
         for form in (t["verb"],t["past"],t["alias"])}
LEXICON.update({"show":"show","showed":"show","shown":"show",
                "inspect":"examine","inspected":"examine"})
FORMS=sorted(LEXICON,key=lambda v:(-len(v),v))
WEEK=r"(monday|tuesday|wednesday|thursday|friday|saturday|sunday)"
CLOCK=r"(?:[01]?\d|2[0-3]):[0-5]\d"
TOKENS=re.compile(r"[a-z0-9]+")
STOP=set("on at the an a did was is to of in".split())


@dataclass(frozen=True)
class Event:
    actor: str
    action: str
    value: str
    day: str
    clock: str=""
    recipient: str=""
    neg: bool=False

    def slot(self):
        return self.actor,self.action,self.day,self.clock,self.recipient


@lru_cache(maxsize=32000)
def parse_event(text):
    """Unsupported scope or hedging yields no event assertion."""
    t=" ".join(text.casefold().split()).rstrip(".?")
    if re.search(r"\b(might|possibly|maybe|if|or|and|whether|perhaps|reportedly|apparently|uncertain|could|before|after|by|until|around|between|probably|allegedly)\b",t):
        return None
    negative=False
    if t.startswith("the claim that ") and t.endswith(" is false"):
        negative=True
        t=t[len("the claim that "):-len(" is false")]
    if t.startswith("at no point on "):
        if negative:
            return None
        negative=True
        t=t.replace("at no point on ","on ",1)
    # One explicit day is required. A clock can narrow an assertion but
    # never expand a narrow denial to an entire day.
    days=re.findall(r"\bon "+WEEK+r"\b",t)
    clocks=re.findall(r"\bat ("+CLOCK+r")\b",t)
    if len(days)!=1 or len(clocks)>1:
        return None
    day=days[0]
    clock=clocks[0].zfill(5) if clocks else ""
    t=re.sub(r"\bon "+WEEK+r"\b,?"," ",t)
    t=re.sub(r"\bat "+CLOCK+r"\b,?"," ",t)
    t=" ".join(t.split())
    if re.search(r"\b(did|was) not\b",t):
        if negative or t.count(" not ")!=1:
            return None
        t=t.replace(" not "," ")
        negative=True
    if re.search(r"\b(not|never|no|without)\b",t):
        return None
    m=re.fullmatch(r"(?:was ([a-z]+)|([a-z]+) was) in room ([a-z0-9]+)",t)
    if m:
        return Event(m[1] or m[2],"occupancy",m[3],day,clock,neg=negative)
    t=t.removeprefix("did ")
    match=re.fullmatch(r"([a-z]+) (?:did )?(.+)",t)
    if match is None:
        return None
    who,phrase=match.groups()
    for verb in FORMS:
        if not phrase.startswith(verb+" "):
            continue
        action=LEXICON[verb]
        obj=phrase[len(verb)+1:]
        recipient=""
        if action=="show":
            m=re.fullmatch(r"(.+) to ([a-z]+)",obj)
            if not m:
                return None
            obj,recipient=m.groups()
        obj=obj.removeprefix("the ")
        if not re.fullmatch("[a-z0-9' -]+",obj):
            return None
        return Event(who,action,obj,day,clock,recipient,negative)
    return None


def direction(q,r,*,disjoint=False):
    """Return the relation of this report to the specific affirmative query."""
    if q is None or q.neg or r is None or q.slot()!=r.slot():
        return None
    if q.value==r.value:
        return "denial" if r.neg else "support"
    # An explicit negative about some OTHER room never denies this room.
    if disjoint and q.action=="occupancy" and q.clock and not r.neg:
        return "denial"
    return None


def conflict(q,a,b,*,disjoint=False):
    if (direction(q,a,disjoint=disjoint)!="support" or
            direction(q,b,disjoint=disjoint)!="denial"):
        return None
    if a.value==b.value and a.neg!=b.neg:
        return "opposite polarity"
    if (not a.neg and not b.neg and disjoint and q.action=="occupancy" and
            q.clock and a.value!=b.value):
        return "exclusive value"
    return None


def overlap(q,text):
    a=set(TOKENS.findall(q.lower()))-STOP
    b=set(TOKENS.findall(text.lower()))-STOP
    return len(a&b)/max(1,len(a|b))


def deliver(frame,*,disjoint=False,mode="checked"):
    """Return scoped ranked citations and any qualified link. No answer."""
    q=parse_event(frame["question"])
    receipts=frame["receipts"]
    candidates={}
    events={r["id"]:parse_event(r["text"]) for r in receipts}
    sides={}
    for r in receipts:
        rid=r["id"]
        event=events[rid]
        side=direction(q,event,disjoint=disjoint and mode!="polarity")
        if (mode=="anyValue" and q is not None and event is not None and
                q.slot()==event.slot() and q.value!=event.value and not event.neg):
            side="denial"
        sides[rid]=side
    for side in ("support","denial"):
        def order(r):
            rid=r["id"]
            weight=2 if sides[rid]==side else 1 if sides[rid] is None else 0
            return (-weight,-overlap(frame["question"],r["text"]),rid)
        candidates[side]=[dict(id=r["id"]) for r in sorted(receipts,key=order)[:3]]
    links=[]
    for left in candidates["support"]:
        for right in candidates["denial"]:
            a,b=left["id"],right["id"]
            if a==b or sides[a]!="support" or sides[b]!="denial":
                continue
            rule=conflict(q,events[a],events[b],disjoint=disjoint)
            if rule or mode=="anyValue":
                links.append(dict(support=a,denial=b,rule=rule or "unrestricted value"))
    seen={c["id"] for group in candidates.values() for c in group}
    return dict(frame,receipts=[r for r in receipts if r["id"] in seen],
                candidates=candidates,links=links)
