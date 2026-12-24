"""One offline materialization per authorized receipt. Questions cannot edit it."""
from dataclasses import asdict, dataclass
from itertools import permutations
from pathlib import Path
import hashlib
import json
import math
import re
import sys

from intervals import Claim, Stamp, Window, allen, match, opposite
from learn import Reading, parts, CALENDAR
from timewords import resolve
HERE=Path(__file__).resolve().parent
sys.path.insert(0,str(HERE.parent/"recall-v7b"))
from normalize import normalized
from pairing import parse_event

UNCERTAIN=re.compile(
    r"\b(might|maybe|perhaps|possibly|may|if|or|whether|could|should|would|supposed|"
    r"expected|probably|scheduled?|planned|booked|roster|due|assigned|intended|asked|"
    r"unsure|uncertain|unclear|unconfirmed|apparently|rumou?r|likely|allegedly|"
    r"unverified|possible|reportedly|unknown|no evidence|no record|cannot confirm|"
    r"not sure|no one (?:saw|knows)|did not see|never saw|was meant)\b",re.I)
NEG=re.compile(r"\b(never|not|no|false|untrue|absent|outside|nowhere|skipped|without|"
               r"denied|denies|didn't|wasn't|wasn’t|didn’t|didnt|wasnt)\b",re.I)
INVALID_OBJECT=set("did was in at on not never during throughout the an a to any time by of from "
                   "all morning afternoon evening monday tuesday wednesday thursday friday saturday sunday".split())
# Limit assertion scope to the two research domains. A source reference is copied
# from the receipt only. A model cannot set provenance, a clock or permissions.
INSPECTION=re.compile(r"\b(?:inspect\w*|examin\w*|check\w*|look\w*|review\w*|survey\w*|"
                      r"scrutini\w*|went over|go over|assessment|assess\w*)\b",re.I)
ROOM=re.compile(r"\broom\s*(?:number\s*|#\s*)?(\d+)\b",re.I)


def wire(data):
    return json.dumps(data,sort_keys=True,ensure_ascii=False,allow_nan=False,separators=(",",":")).encode()


def digest(data):
    return hashlib.sha256(wire(data)).hexdigest()


@dataclass(frozen=True)
class Extraction:
    claim:Claim|None
    method:str
    reason:str
    clock:str


def validate(raw,text,question=False):
    if type(raw) is not Reading or any(type(x) is not str for x in (raw.actor,raw.item,raw.action,raw.polarity)):
        return False
    if type(raw.confidence) is not float or not math.isfinite(raw.confidence) or not .55<=raw.confidence<=1:
        return False
    if raw.action not in {"inspect","occupy"} or raw.polarity not in {"positive","negative"}:
        return False
    if raw.actor in CALENDAR or not re.fullmatch("[a-z][a-z-]*",raw.actor):
        return False
    ws=[w.lower() for w in parts(text)]
    if raw.actor not in ws or raw.actor in {"it","someone","somebody","he","she","they","you","we","i","the","this","there"}:
        return False
    item=raw.item.split()
    if not item or len(item)>7 or raw.item!=" ".join(item) or raw.actor in item:
        return False
    if not any(ws[i:i+len(item)]==item for i in range(len(ws))):
        return False
    if raw.action=="occupy":
        if ROOM.findall(text)!=[raw.item] or not raw.item.isdigit() or INSPECTION.search(text):
            return False
    elif (not INSPECTION.search(text) or set(item)&INVALID_OBJECT or
          not all(re.fullmatch("[a-z][a-z-]*",w) for w in item)):
        return False
    # Reject polarity inconsistencies, compound negation or uncertain readings
    # rather than silently treating them as unambiguous positive reports.
    cues=NEG.findall(text)
    if len(cues)>1 or bool(cues)!=(raw.polarity=="negative"):
        return False
    return not (question and raw.polarity!="positive")


def fallback(text):
    event=parse_event(normalized(text))
    if not event or event.action not in ("occupancy","examine"):
        return None
    return Reading(event.actor,"inspect" if event.action=="examine" else "occupy",
                   event.value,"negative" if event.neg else "positive",1.)


def convert_event(raw):
    if raw is None:
        return None
    if type(raw) is not dict or set(raw)!={"start","end"}:
        raise ValueError("Invalid event envelope")
    return Window(Stamp(**raw["start"]),Stamp(**raw["end"]))


def extract(model,text,source,event=None,*,question=False):
    """Two comparators share only the source and temporal validator."""
    clock="event metadata" if event is not None else "wording"
    win=resolve(text,event)
    def abstain(reason):
        return Extraction(None,"withhold",reason,clock)
    if not win:
        return (abstain("clock"),)*3
    if UNCERTAIN.search(text) or (not question and text.strip().endswith("?")):
        return (abstain("unasserted"),)*3
    def create(raw,method):
        if not validate(raw,text,question):
            return abstain("unsupported or invalid")
        try:
            value=Claim(raw.actor,raw.action,raw.item,win,
                        "never" if raw.polarity=="negative" else "some",raw.polarity,source)
        except ValueError:
            return abstain("invalid record")
        return Extraction(value,method,"validated",clock)
    learned=model.read(text)
    primary=create(learned,"trained")
    rule=create(fallback(text),"rule")
    if type(learned) is not Reading or learned.polarity=="unknown":
        # Do not overwrite a non-assertion with an affirmative fallback.
        hybrid=abstain("model uncertain")
    else:
        hybrid=primary if primary.claim else rule
    return hybrid,primary,rule


class Ledger:
    """Synthetic receipt-time replay. No database, global cache or external loader."""
    def __init__(self,model,version):
        self.model=model
        self.version=version
        self._rows={}

    def ingest(self,frame):
        added=[]
        for r in frame["receipts"]:
            if r["reader"]!=frame["reader"] or r["source"]!="assumption":
                raise ValueError("Unverified reader or source")
            born,seen=Stamp(**r["occurred"]),Stamp(**r["received"])
            event=convert_event(r["event"])
            cutoff=Stamp(frame["asOf"]["day"],frame["asOf"]["beat"])
            if not born<=seen<cutoff or (event and event.end>born):
                raise ValueError("Invalid clock order")
            key=(frame["project"],frame["branch"],frame["reader"],r["id"],self.version)
            identity=digest(r)
            if key not in self._rows:
                entry=extract(self.model,r["text"],r["sourceRef"],event)
                if any(x.claim and x.claim.window.end>born for x in entry):
                    raise ValueError("Unsupported future claim")
                self._rows[key]=(identity,entry)
            saved,views=self._rows[key]
            if saved!=identity:
                raise ValueError("Refuse to rewrite historical receipt")
            added.append(views)
        return tuple(added)

    @property
    def writes(self):
        return len(self._rows)


def compare(q,receipts,readings,equal_only=False):
    links=[]
    if q.claim:
        for i,j in permutations(range(len(receipts)),2):
            a,b=readings[i].claim,readings[j].claim
            if not a or not b:
                continue
            if equal_only and not a.window==b.window==q.claim.window:
                continue
            rule=match(q.claim,a,b,disjoint=True,beats_per_day=1440)
            if rule:
                links.append(dict(support=i,denial=j,rule=rule,relation=allen(a.window,b.window)))
    return dict(links=links,complete=bool(q.claim and all(x.claim for x in readings)))


def predict(model,version,frames):
    """The entire authorized receipt pass finishes before reading any question."""
    ledger=Ledger(model,version)
    archive=[ledger.ingest(f) for f in frames]
    output=[]
    for f,views in zip(frames,archive,strict=True):
        questions=extract(model,f["question"],"query",question=True)
        result={}
        for i,arm in enumerate(("hybrid","trained","rules")):
            readings=[row[i] for row in views]
            result[arm]=compare(questions[i],f["receipts"],readings)
            if i==0:
                result["equal"]=compare(questions[i],f["receipts"],readings,True)
                result["query"]=asdict(questions[i])
                result["receipts"]=[dict(id=r["id"],source=r["sourceRef"],made=r["occurred"],
                                     learned=r["received"],**asdict(x))
                                     for x,r in zip(readings,f["receipts"],strict=True)]
                result["linkReading"]="no resolved link" if not result[arm]["links"] else "conflicting accounts"
        output.append(result)
    if ledger.writes!=sum(len(f["receipts"]) for f in frames):
        raise ValueError("Duplicate fixture identity")
    return output
