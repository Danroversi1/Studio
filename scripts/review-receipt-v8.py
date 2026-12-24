"""Review saved predictions without re-running the held-out inputs. No network or JS."""
from hashlib import sha256
from html import escape as e
from pathlib import Path
import json
import sys

B=Path(__file__).resolve().parents[1]/"benchmarks"
# Separate manual audit after the sealed predictions were graded. Zero-based rows.
TRUNC={11:"blue mail cart",34:"west clock face",37:"silver pocket watch",48:"main attic window",
       50:"south pier ladder",52:"red cargo bicycle",61:"east sluice gate"}
DAYS="Mon Tue Wed Thu Fri Sat Sun".split()


def read(s):
    prefix="receipt-recall-"+s+"."
    def raw(k):
        return (B/(prefix+k+".json")).read_bytes()
    def parsed(k):
        return json.loads(raw(k))
    def sha(k):
        return sha256(raw(k)).hexdigest()
    g=parsed("grade")
    p=parsed("predictions")
    assert sha("key")==g["key"] and sha("predictions")==g["predictions"]
    assert sha("pin")==p["pin"] and sha("inputs")==p["inputs"]
    key=parsed("key")
    outputs=p["outputs"]
    inputs=parsed("inputs")
    assert set(outputs)==set(key)=={q["id"] for q in inputs}
    for arm,summary in g["arms"].items():
        success=fail=complete=0
        for uid,y in key.items():
            result=outputs[uid][arm]
            complete+=int(result["complete"])
            links=result["links"]
            if y["label"]=="dispute":
                if len(links)==1:
                    link=links[0]
                    success+=int((link["support"],link["denial"])==(y["support"],1-y["support"]))
            else:
                fail+=int(bool(links))
        assert [success,fail,complete]==[summary["overall"][m]["hits"] for m in ("exact","false","complete")]
    return inputs,outputs,key,g


def clock(w):
    start,end=w["start"],w["end"]
    a=start["beat"]
    b=end["beat"]+1440*(end["day"]-start["day"])
    def fmt(x):
        return f"{x//60:02d}∶{x%60:02d}"
    pretty=fmt(a) if b==a+1 else ("whole day" if (a,b)==(0,1440) else fmt(a)+"–"+fmt(b))
    return DAYS[start["day"]-1]+" · "+pretty


def annotation(report):
    c=report["claim"]
    if c is None:
        return "No reading · "+e(report["reason"])
    entity=("Room " if c["action"]=="occupy" else "")+c["object"]
    relation="in" if c["action"]=="occupy" else "inspect"
    quant="at some point" if c["quantifier"]=="some" else "never"
    return e(f'{c["actor"]} · {relation} · {entity} · {quant} · '+clock(c["window"]))


def panel(s):
    inputs,outputs,key,g=read(s)
    method="primary" if s=="v8b" else "hybrid"
    groups={"short":[],"miss":[],"intact":[],"controls":[]}
    for i,x in enumerate(inputs):
        uid=x["id"]
        r=outputs[uid]
        y=key[uid]
        link=r[method]["links"]
        if s=="v8b" and i in TRUNC:
            label="Linked with a shortened object"
            group="short"
            obj=r["query"]["claim"]["object"]
            assert link and all(obj==z["claim"]["object"] for z in r["receipts"])
            assert all(TRUNC[i] in w.lower() for w in (x["question"],*x["texts"]))
            warning=f'<aside>All three readings shortened “{e(TRUNC[i])}” to “{e(obj)}”. The registered metric still counts this link.</aside>'
        elif link:
            group,label,warning="intact","Linked with the full object",""
        elif y["label"]=="dispute":
            group,label,warning="miss","Missed dispute",""
        else:
            group,label,warning="controls",y["label"].capitalize()+" · no link",""
        excerpt=""
        for letter,text,row in zip(("A","B"),x["texts"],r["receipts"],strict=True):
            excerpt+=f'<div class="source"><strong>Report {letter}</strong><p>{e(text)}</p><div class="fields">{annotation(row)}</div></div>'
        reference="Support came from "+("A" if y["support"]==0 else "B")+". " if y["label"]=="dispute" else ""
        signal=e(link[0]["rule"].capitalize()+" · "+link[0]["relation"]) if link else "No conflict linked"
        status="All fields filled" if r[method]["complete"] else "Incomplete reading"
        body=f'''<details class="{group}"{" open" if s=="v8b" and i==37 else ""}>
<summary><span>{s.upper()} · {i+1:02} · {label}</span>{e(x["question"])}</summary>
<div class="fields">{annotation(r["query"])}</div>{warning}
<div class="pair">{excerpt}</div>
<div class="result">{signal} · {status}</div>
<p><strong>Reference</strong> {reference}{e(y["why"])}</p>
<small>Source records · {e(uid)} · Statements on day 8, received day 9, read day 10</small>
</details>'''
        groups[group].append((i,body))
    for a in groups.values():
        a.sort(key=lambda z:(z[0]!=37,z[0]))
    return "".join(x[1] for a in groups.values() for x in a)


header="""<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none';style-src 'unsafe-inline';base-uri 'none'">
<title>What did the reader remember? · Studio</title>
<style>
*{box-sizing:border-box}body{margin:0;color:#173838;background:#f6f4ee;font:16px/1.52 system-ui,sans-serif}
header{background:#123b3c;color:#fffaf0;padding:34px 0}header>div,main{max-width:928px;width:92vw;margin:auto}
span,strong,small,.caps,.result{font:600 12px/1.55 ui-monospace,monospace;letter-spacing:.05em;text-transform:uppercase}
header .caps{color:#a6e5c5}h1,h2{font:normal 34px/1.12 Georgia,serif;letter-spacing:-.025em}
h1{font-size:clamp(35px,5.8vw,64px);margin:17px 0}h2{margin:26px 0 10px}
p{margin:8px 0 14px}header p{color:#d6ece5;max-width:750px;margin-bottom:0}
.metrics{display:grid;grid-template-columns:repeat(3,1fr);gap:1px;border:1px solid #c8d1cc;background:#c8d1cc;border-radius:8px;overflow:hidden;margin:24px 0 15px}
.metrics div{padding:18px;background:white}b{display:block;font:normal 36px/1.3 Georgia,serif}em{font:normal 14px/1.4 system-ui;color:#536963}
details{padding:0 18px 16px;border-radius:9px;background:white;border:1px solid #cedbd5;margin:9px 0;overflow-wrap:anywhere}
details:not([open]){padding-bottom:0}summary{cursor:pointer;font-weight:600;list-style:none;position:relative;padding:15px 27px 15px 0}
summary:after{content:'+';position:absolute;right:2px;top:18px;font-size:22px}
details[open] summary:after{content:'−'}span{display:block;color:#07604f;margin-bottom:4px}
.short span,.miss span{color:#a4381f}aside{padding:13px 16px;border-left:4px solid #b14721;background:#f8eee2;margin:14px 0}
.pair{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin:14px 0}.source{padding:15px;background:#ecf3ef;border-radius:6px}
.source p{font:21px/1.28 Georgia,serif}.fields,small,footer{font-size:14px;color:#44645d}
small{font-size:11px}.result{border-top:1px solid #d2dfda;padding-top:12px;color:#24564d}
label{display:inline-block;padding:6px 8px 6px 0;margin-right:8px;cursor:pointer}input{accent-color:#125e55}
#problem:checked~section details:is(.intact,.controls),#linked:checked~section details:is(.miss,.controls),#control:checked~section details:not(.controls){display:none}
#old:not(:checked)~#first{display:none}#old:checked~#second{display:none}
footer{padding:24px 0 40px}a{color:#126552}
@media(max-width:640px){.pair,.metrics{grid-template-columns:1fr}.metrics div{padding:10px 14px}b{display:inline-block;font-size:28px;margin-right:8px}details{padding:0 12px 12px}h2{font-size:28px}}
</style></head>
<body><header><div><div class="caps">Studio · Memory 08 · Offline review</div>
<h1>What did the reader remember?</h1>
<p>Two reports disagreed about a silver pocket watch. The engine found the disagreement. It remembered the object only as “silver”.</p>
</div></header><main>
<div class="metrics"><div><b>18 / 32</b><em>disputes linked in v8b</em></div>
<div><b>11 / 32</b><em>links with full object names in the later audit</em></div>
<div><b>0 / 32</b><em>false links among controls</em></div></div>
<p>V8b needed 26 correct links. Of the 18 it got, eight required comparing different time windows. The original single-name method found none on this set. Thirteen of 16 compatible controls and none of 16 uncertain controls produced a complete reading.</p>
<h2>Inspect the two reports</h2>
<p>Each case shows the original words and the reader’s extracted fields. The stored times below describe the event claimed in the statement. An empty reading leaves the question open.</p>
<input id="problem" name="group" type="radio" checked><label for="problem">Misses and short objects</label>
<input id="linked" name="group" type="radio"><label for="linked">Linked</label>
<input id="control" name="group" type="radio"><label for="control">Controls</label>
<input id="all" name="group" type="radio"><label for="all">All</label><br>
<input type="checkbox" id="old"><label for="old">Show the first v8 packet instead</label>
"""
if __name__=="__main__":
    print(header)
    print('<section id="second"><h2>V8b · Full names and time ranges</h2>',panel("v8b"),'</section>')
    print('<section id="first"><h2>V8 · Original method</h2><p>The first packet was a separate test. All 128 reports were withheld. The validator required a single-word name.</p>',panel("v8"),'</section>')
    print('<footer>All examples are fictional. No private case material is included. The 11 full-object matches are a manual audit after grading. The method has yet to demonstrate reliable everyday recall or human behavioural fidelity.</footer></main></body></html>')
