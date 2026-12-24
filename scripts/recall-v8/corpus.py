"""Authored supervision. No case files, probe vocabulary or evaluation results are read."""
import re
from random import Random

NAMES="Asha Ben Carmen Devika Emil Faye Greg Hugo India Jan Kai Laurel Max Naya Otis Pia Qasim Rosa Sami Tess Ugo Vera Will Yasmin Zoe".split()
ITEMS="""brake|fuse box|latch|safety rail|antenna|lower storage tank|laundry cart|spare battery|stairwell|north door|red switch|water supply line|cooling tower|drawing|storage bin|wall socket|anchor|orange life raft|tire|parcel|upper shelf|floor|engine|radio|circuit|roof|hull|generator|elevator motor|ceiling fan|relay|clutch|conveyor belt|panel|artwork|pump|balcony|intake pipe|room divider|emergency exit sign|desk|bridge|windshield|reservoir|gate|power cable|kayak|door seal|reel|crate|assembly|transmitter""".split("|")
DAYS="Monday Tuesday Wednesday Thursday Friday Saturday Sunday".split()

# A and X mark gold spans in training rows only. T is an unmarked time phrase.
INSPECT={
"positive":"""A inspected the X T
A completed an inspection of the X T
The X was examined by A T
A carried out a check of the X T
A made an inspection of the X T
A checked the X T
A examined the X T
A inspected the X in person T
The X got a thorough inspection from A T
A gave the X a close look T
A went over the X T
A looked over the X T
A looked the X over T
A took a close look at the X T
A did inspect the X T
A performed the inspection of the X T
A was the one who inspected the X T
A's inspection of the X took place T
A checked over the X T
I saw A inspect the X T
Our logs show that A inspected the X T
A conducted an inspection of the X T
A inspected the X at some point T
A finished inspecting the X T
A inspected the X once T
The X was inspected by A T
A did a visual inspection of the X T
A personally checked the X T
A ran a check on the X T
A scrutinized the X T""",
"negative":"""A did not inspect the X T
A never inspected the X T
A didn't inspect the X T
A did not examine the X T
At no point T did A inspect the X
The X was not inspected by A T
A did no inspection of the X T
It is false that A inspected the X T
The claim that A inspected the X T is false
It is untrue that A inspected the X T
A never examined the X T
A did not check the X T
The X received no inspection from A T
A did not inspect the X at any time T
A went without inspecting the X T
A didn't look over the X T
A did not carry out an inspection of the X T
A made no inspection of the X T
A never once inspected the X T
A did not so much as look at the X T
Not once T did A inspect the X
No inspection of the X by A took place T
A skipped the inspection of the X T
The X wasn't examined by A T
A did not perform an inspection of the X T""",
"unknown":"""A might have inspected the X T
A was supposed to check the X T
A planned to examine the X T
There is no record of A inspecting the X T
No one knows if A examined the X T
A was scheduled to inspect the X T
A may not have checked the X T
A was asked to inspect the X T
The claim that A inspected the X T is unconfirmed
I don't know whether A inspected the X T
I never saw A inspect the X T
A intended to inspect the X T
A promised to inspect the X T
A was thinking of checking the X T
The report about A inspecting the X T is inconclusive
A borrowed the X T
A left the X alone with the contractor T
A repaired the X T
A was assigned to inspect the X T""",
"question":"""Did A inspect the X T
Was the X inspected by A T
Did A check the X T
Did A examine the X T
Did A perform an inspection of the X T
Did A look over the X T
Did A inspect the X at any point T"""}
ROOM={
"positive":"""A was in Room X T
A was inside room X T
A was standing in Room X T
A was seated inside Room X T
A was sitting in Room X T
A was physically present in Room X T
A was located in Room X T
A occupied Room X T
A was present in room X T
I saw A in room X T
A was working in Room X T
The camera showed A inside Room X T
A stood in Room X T
A sat in room X T
Room X was where A was T
A was in Room X at that moment T
A was still in room X T
We found A in Room X T
A was there in room X T
A was meeting the team inside Room X T""",
"negative":"""A was not in Room X T
A wasn't inside Room X T
A was nowhere in Room X T
A was absent from Room X T
A was never in Room X T
A was not present in Room X T
A was not physically in Room X T
A was outside Room X T
A wasn't in Room X T
It is false that A was in room X T
At no point T was A in Room X""",
"unknown":"""A was expected in Room X T
The schedule put A in Room X T
A might have been inside Room X T
A had a booking for Room X T
A was due in Room X T
A booked Room X T
The rumor placed A inside Room X T
The roster listed A in Room X T
A could have been in Room X T
A would be in Room X T
A was heading toward Room X T
A may have been in Room X T
A was meant to be in Room X T
A's meeting was scheduled for Room X T
A's name appeared on the sheet for Room X T
I cannot confirm A was in Room X T
A was told to go to Room X T""",
"question":"""Was A in Room X T
Was A inside Room X T
Was A present in Room X T
Was A physically in Room X T
Was A located in Room X T"""}


def training():
    rng=Random(8188)
    data=[]
    for action,templates in (("inspect",INSPECT),("occupy",ROOM)):
        for kind,forms in templates.items():
            for form in forms.splitlines():
                for j in range(24):
                    name=rng.choice(NAMES)
                    value=rng.choice(ITEMS) if action=="inspect" else str(rng.randrange(1,641))
                    day=rng.choice(DAYS)
                    clock=rng.choice(["12:40 pm","10:15","ten past two in the afternoon",
                                      "4 p.m.","noon","half past nine in the morning","08:32","7:45 am","midnight"])
                    phrase=rng.choice(["on "+day,day+" morning","on "+day+" afternoon",
                                       "on "+day+" evening","at "+clock+" on "+day,
                                       "on "+day+" at "+clock])
                    if action=="occupy" and j%4:
                        phrase="at "+clock+" on "+day
                    base=form
                    if j%3==0 and form.endswith(" T"):
                        base="T, "+form[:-2]
                    if j%6==4 and form.endswith(" T"):
                        base=form[:-2]
                    # Replace spans independently to avoid A/X substitutions inside names.
                    spans={"A":name,"X":value,"T":phrase}
                    text=re.sub(r"\b[AXT]\b",lambda m:spans[m[0]],base)+("?" if kind=="question" else ".")
                    if name not in text or value not in text:
                        raise ValueError("Missing training span")
                    data.append((text,name,value,action,"positive" if kind=="question" else kind))
    return data
