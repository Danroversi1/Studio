"""Bounded follow-up on identity spans. Uses the original v8 relation and stance weights."""
from dataclasses import replace,asdict
import re
from identity import Names
import ranges
import ledger
from intervals import Claim,Stamp
from ledger import Extraction,digest,compare
from learn import Reading

MODES=("primary","namesOnly","original","trained","rules","equal")


def restore(result,actor,symbol):
    if not result.claim:
        return result
    if result.claim.actor!=symbol:
        return Extraction(None,"withhold","inconsistent identity",result.clock)
    try:
        return replace(result,claim=replace(result.claim,actor=actor))
    except ValueError:
        return Extraction(None,"withhold","invalid restored name",result.clock)


def interpreted(model,text,source,event,question):
    clock="event metadata" if event else "wording"
    def decline(reason):
        return Extraction(None,"withhold",reason,clock)
    win=ranges.resolve(text,event)
    if not win:
        return (decline("clock"),)*3
    guard=re.sub(r"\bat or (before|after)\b",r"\1",text,flags=re.I)
    if ledger.UNCERTAIN.search(guard) or (not question and text.strip().endswith("?")):
        return (decline("unasserted"),)*3
    def propose(r,method):
        if not ledger.validate(r,text,question):
            return decline("unsupported or invalid")
        try:
            claim=Claim(r.actor,r.action,r.item,win,"some" if r.polarity=="positive" else "never",
                        r.polarity,source)
        except ValueError:
            return decline("invalid record")
        return Extraction(claim,method,"validated",clock)
    reading=model.read(text)
    trained=propose(reading,"trained")
    fallback=propose(ledger.fallback(text),"rule")
    hybrid=decline("model uncertain") if type(reading) is not Reading or reading.polarity=="unknown" else (
        trained if trained.claim else fallback)
    return hybrid,trained,fallback


def readings(models,text,source,event=None,question=False):
    model,names=models
    baseline=ledger.extract(model,text,source,event,question=question)[0]
    identified=names.identify(text)
    if not identified:
        empty=Extraction(None,"withhold","ambiguous name",baseline.clock)
        return empty,empty,baseline,empty,empty
    actor,symbol,short=identified
    original_clock=ledger.extract(model,short,source,event,question=question)[0]
    hybrid,trained,rule=interpreted(model,short,source,event,question)
    def undo(r):
        return restore(r,actor,symbol)
    return undo(hybrid),undo(original_clock),baseline,undo(trained),undo(rule)


class Store:
    def __init__(self,models,version):
        self.models=models
        self.version=version
        self.rows={}

    def write(self,f):
        records=[]
        for r in f["receipts"]:
            key=f["project"],f["branch"],f["reader"],r["id"],self.version
            born,seen=Stamp(**r["occurred"]),Stamp(**r["received"])
            cutoff=Stamp(f["asOf"]["day"],f["asOf"]["beat"])
            event=ledger.convert_event(r["event"])
            if (r["reader"]!=f["reader"] or r["source"]!="assumption" or
                not born<=seen<cutoff or (event and event.end>born)):
                raise ValueError("Scope or clock violation")
            if key not in self.rows:
                values=readings(self.models,r["text"],r["sourceRef"],event)
                if any(v.claim and v.claim.window.end>born for v in values):
                    raise ValueError("Future claim")
                self.rows[key]=digest(r),values
            saved,views=self.rows[key]
            if saved!=digest(r):
                raise ValueError("Changed historical receipt")
            records.append(views)
        return records


def predict(models,version,frames):
    archive=Store(models,version)
    saved=[archive.write(f) for f in frames]
    if len(archive.rows)!=sum(len(f["receipts"]) for f in frames):
        raise ValueError("Duplicate identity")
    output=[]
    for f,recs in zip(frames,saved,strict=True):
        queries=readings(models,f["question"],"query",question=True)
        result={}
        for index,arm in enumerate(MODES[:-1]):
            selected=[r[index] for r in recs]
            result[arm]=compare(queries[index],f["receipts"],selected)
            if index==0:
                result["equal"]=compare(queries[0],f["receipts"],selected,True)
                result["query"]=asdict(queries[0])
                result["receipts"]=[dict(id=r["id"],source=r["sourceRef"],made=r["occurred"],
                                     learned=r["received"],**asdict(x))
                                     for x,r in zip(selected,f["receipts"],strict=True)]
        output.append(result)
    return output
