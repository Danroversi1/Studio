"""Scoped paraphrase normalization for the offline follow-up.

Unrecognized readings remain available even if no event is extracted.
The unmodified v7 gate still checks scope, relation, roles and polarity.
"""
from functools import lru_cache
from pathlib import Path
import re
import sys

sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"recall-v7"))
from pairing import deliver as original, WEEK

HOURS=("twelve one two three four five six seven eight nine ten eleven").split()
NUMBERS=dict(zip(HOURS,[12]+list(range(1,12))))
HOUR="(?:"+ "|".join(HOURS)+")"
DAY=WEEK[1:-1]
TIME=r"\b(\d{1,2})(?::([0-5]\d))?\s*(am|pm)\b"
HEDGE=r"\b(about|approximately|around|roughly|near|sometime|towards|almost|due|expected|reportedly|possibly|supposed|scheduled|planned|probably|suggested|seemed|likely|may have|might|could|would|whether|if|or|perhaps|between|before|after|by then|by noon|until)\b"


def ampm(m):
    hour=int(m[1])
    if not 1<=hour<=12:
        return "invalid time"
    return f"{hour%12+(12 if m[3]=='pm' else 0):02}:{m[2] or '00'}"


def word_hour(m):
    minutes={"half past ":30,"quarter past ":15,None:0}
    return f"{NUMBERS[m[2]]}:{minutes[m[1]]:02}"


@lru_cache(maxsize=32000)
def normalized(text):
    t=" ".join(text.casefold().replace("’","'").replace("a.m.","am").replace("p.m.","pm").split()).rstrip("?.")
    # Preserve a known phrasal verb before filtering approximate times.
    t=re.sub(r"\bput wrapping paper around\b","wrapped",t)
    if re.search(HEDGE,t):
        return "uncertain whether "+t
    t=re.sub(r"\b(noon|midday)\b","12:00",t)
    t=re.sub(r"\bmidnight\b","00:00",t)
    t=" ".join(re.sub(r"\b(precisely|exactly|sharp)\b","",t).split())
    t=re.sub(r"\bthat ("+DAY+r")\b",r"on \1",t)
    t=re.sub(r"^("+DAY+r")\b",r"on \1",t)
    if re.search(r"\b"+HOUR+r"\b",t) and not re.search(r"\b(am|pm|morning|afternoon|evening)\b",t):
        return "uncertain whether "+t
    t=re.sub(r"\b(half past |quarter past )?("+HOUR+r")(?: o'clock)?\b(?= (?:on|in the|am|pm)\b|,|$)",word_hour,t)
    # Bare times in words require a period. Never infer one from the query.
    if re.search(r"\b(morning|afternoon|evening)\b",t):
        period="am" if "morning" in t else "pm"
        explicit=re.findall(r"\b(am|pm)\b",t)
        if (len(re.findall(r"\b(morning|afternoon|evening)\b",t))!=1 or
                (explicit and explicit!=[period]) or
                (not explicit and not re.search(r"\d{1,2}:\d{2}",t))):
            return "uncertain whether "+t
        t=re.sub(r"\b(?:in the )?(morning|afternoon|evening)\b","",t)
        if not re.search(r"\b(am|pm)\b",t):
            t=re.sub(r"(\d{1,2}:\d{2})\b",r"\1 "+period,t)
    t=re.sub(TIME,ampm,t)
    t=re.sub(r"\b(?:at )?(\d{1,2}:[0-5]\d)\b",lambda m:"at "+m[1].zfill(5),t)
    t=re.sub(r"\b(?:was|is) (standing |seated |sitting |located |physically )?(?:inside|in) (?:the )?(room) ","was in room ",t)
    t=re.sub(r"\b(?:was|is) not (?:inside|in) (?:the )?room ","was not in room ",t)
    t=re.sub(r"\bwasn't\b","was not",t)
    t=re.sub(r"\bdidn't\b","did not",t)
    if t.startswith("it is false that "):
        t="the claim that "+t[len("it is false that "):]+" is false"
    t=re.sub(r"\bnever (?:examined|inspected)\b","did not inspect",t)
    t=re.sub(r"\b(?:carried out|performed|conducted|made) an inspection of\b","inspected",t)
    t=re.sub(r"\blooked over\b","inspected",t)
    t=re.sub(r"\blooked (the [a-z -]+?) over\b",r"inspected \1",t)
    t=re.sub(r"\balso (examined|inspected)\b",r"\1",t)
    t=re.sub(r"\b(the [a-z -]+?) was (not )?(inspected|examined) by ([a-z]+)\b",
             lambda m:m[4]+(" did not inspect " if m[2] else " inspected ")+m[1],t)
    return " ".join(t.split())


def deliver(frame,**options):
    # Match on normalized readings and return the exact original words and sources.
    raw={r["id"]:r for r in frame["receipts"]}
    reading=dict(frame,question=normalized(frame["question"]),
                 receipts=[dict(r,text=normalized(r["text"])) for r in frame["receipts"]])
    result=original(reading,**options)
    return dict(result,question=frame["question"],receipts=[raw[r["id"]] for r in result["receipts"]])
