"""Synthetic crossover with disputed and compatible scopes in every archive."""
from random import Random
from dataclasses import asdict
from intervals import Stamp,Window
from corpus import DAYS

PEOPLE="Anya Bo Carly Dario Elena Flor Gabe Hana Isa Jonah Kent Lena Mira Nelly Oren Pablo Quin Rae Sean Tomas Uma Vito Willow Xavier Yael Zed Andre Bree Cory Dorian Etta Finn".split()
THINGS="""lift motor|harness|tool case|south exit|patrol boat|test stand|carriage|security camera|filter|signal box|supply valve|access hatch|clamp|observation deck|front tire|handrail|first aid kit|bulkhead|storm drain|conduit|window|pier|ladder|charging station|rear axle|loading platform|safety line|floor tile|shelf bracket|spare wheel|hose|turbine""".split("|")


def fixture():
    rng=Random(819)
    packets,key=[],{}
    for frame,(name,item) in enumerate(zip(PEOPLE,THINGS,strict=True)):
        people=[name,PEOPLE[(frame+13)%32]]
        day=frame%7+1
        when=DAYS[day-1]
        wide=asdict(Window(Stamp(day,0),Stamp(day+1,0)))
        small=asdict(Window(Stamp(day,360),Stamp(day,720)))
        for kind in ("worded","metadata","occupancy"):
            for flip in (0,1):
                reports=[]
                for i,who in enumerate(people):
                    positive,negative=(small,wide) if i==flip else (wide,small)
                    if kind=="worded":
                        pos,neg=(when+" morning","on "+when) if i==flip else ("on "+when,when+" morning")
                        lines=[f"{who} inspected the {item} {pos}.",f"{who} never inspected the {item} {neg}."]
                    elif kind=="metadata":
                        lines=[f"{who} inspected the {item}.",f"{who} never inspected the {item}."]
                    else:
                        hour="10:30" if i==flip else "11:30"
                        lines=[f"{who} was in Room {100+frame} at 10:30 on {when}.",
                               f"{who} was in Room {200+frame} at {hour} on {when}."]
                    for j,text in enumerate(lines):
                        event=(positive,negative)[j] if kind=="metadata" else None
                        reports.append((i,j,text,event))
                rng.shuffle(reports)
                for i,who in enumerate(people):
                    uid=f"s{rng.getrandbits(64):016x}"
                    q=(f"Was {who} in Room {100+frame} at 10:30 on {when}?" if kind=="occupancy"
                       else f"Did {who} inspect the {item} on {when}?")
                    packets.append(dict(id=uid,question=q,words=[r[2] for r in reports],events=[r[3] for r in reports]))
                    ids=[next(j for j,x in enumerate(reports) if x[:2]==(i,s)) for s in (0,1)]
                    key[uid]=dict(frame=frame,group=kind,refs=ids if i==flip else [])
    rng.shuffle(packets)
    if len(key)!=384:
        raise ValueError("Wrong study size")
    return packets,key
