"""Export the two saved synthetic diagnostics with no remote assets or executable scripts."""
from hashlib import sha256
from html import escape
from pathlib import Path
import json

ROOT=Path(__file__).resolve().parents[1]
B=ROOT/"benchmarks"
sections=[]
for study in ("v7b","v7"):
    prefix=B/("receipt-recall-"+study)
    def raw(name):
        return Path(str(prefix)+"."+name+".json").read_bytes()
    def read(name):
        return json.loads(raw(name))
    grade=read("grade")
    output=read("predictions")
    if (sha256(raw("predictions")).hexdigest()!=grade["predictions"] or
            sha256(raw("probe")).hexdigest()!=output["probe"] or
            sha256(raw("pin")).hexdigest()!=output["pin"]):
        raise ValueError("Stored file has changed")
    rows=read("probe")
    result=grade["counts"]
    parts=[]
    errors=grade["errorRowsZeroBased"]
    order=errors+[i for i in range(len(rows)) if i not in errors]
    for i in order:
        row=rows[i]
        rec=output["outputs"][i]
        reading=rec["links"][0]["rule"] if rec["links"] else "No link proposed"
        if "parsed" in rec:
            gaps=[s for s,k in zip(("question","A","B"),rec["parsed"]) if not k]
            reading+=" · "+("Unparsed — "+", ".join(gaps) if gaps else "All three strings parsed")
        flag="Missed dispute" if i in errors else "Dispute linked" if rec["links"] else "No link"
        title=f"{study.upper()} · {i+1:02} · {flag}"
        words="".join(f'<p><strong>{k}</strong> {escape(s)}</p>' for k,s in zip("AB",row["texts"]))
        reason=escape(row["why"])
        k="error" if i in errors else "other"
        opened=" open" if i==errors[0] and study=="v7b" else ""
        parts.append(f'<details class="{k}"{opened}><summary><span>{title}</span>{escape(row["question"])}</summary>'
                     f'{words}<p class="label">Reference · {escape(row["expected"])}</p><p>{reason}</p>'
                     f'<p class="read">{escape(reading)}</p></details>')
    sections.append(f'<section id="{study}"><h2>{study.upper()} · {result["disputeCorrect"]} of {result["dispute"]} disputes linked</h2>'
                    f'<p>{len(rows)} synthetic cases. Misses appear first. Select a question to compare the reports.</p>'
                    +''.join(parts)+'</section>')
print("""<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none';style-src 'unsafe-inline';base-uri 'none'">
<title>Can both reports be true? · Studio</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#f5f4ef;color:#183936;font:16px/1.5 system-ui,sans-serif}
main,header>div{width:min(900px,92vw);margin:auto}header{background:#103a39;color:#faf8ef;padding:38px 0}
h1,h2{font:normal clamp(38px,6vw,60px)/1.1 Georgia,serif;letter-spacing:-.025em;margin:18px 0 8px}
h2{font-size:clamp(26px,4vw,36px);margin:32px 0 8px}header p{max-width:710px;color:#d1e6de}
.tag,summary span,.label{display:block;font:600 12px/1.5 monospace;letter-spacing:.06em;text-transform:uppercase}
.tag{color:#97dcc6}section{margin:30px 0}p{margin:8px 0 14px}
table{border-collapse:collapse;width:100%;font-size:15px;table-layout:fixed}
td,th{border-bottom:1px solid #c9d4cb;padding:10px 6px;text-align:left;overflow-wrap:anywhere}
th:first-child{width:44%}
aside{padding:12px 18px;border-left:4px solid #a74a29;background:#f5e7d8;margin:20px 0}
summary{cursor:pointer;list-style:none;font-weight:550;padding:16px 38px 16px 18px;position:relative}
summary:after{content:'+';position:absolute;right:14px;top:17px;font-size:22px}details[open] summary:after{content:'−'}
summary span,.label{margin-bottom:4px;color:#186654}details{background:white;margin:8px 0;border:1px solid #d8dfd8;border-radius:8px}
.error summary span{color:#a23d20}details p{margin:0 18px 12px}details strong{color:#296956;padding-right:8px}
.read{color:#4d6260;font-size:14px;padding:10px 0;border-top:1px solid #dae1dc}
input:checked~section details.other{display:none}input{accent-color:#125c51;width:18px;height:18px;vertical-align:middle}
label{cursor:pointer}a{color:#12614f}nav{display:flex;gap:18px;flex-wrap:wrap;margin:18px 0}
footer{font-size:14px;color:#445755;margin:36px 0}
@media(max-width:520px){td,th{padding:8px 3px;font-size:13px}summary{font-size:15px}header{padding:26px 0}}
</style></head><body><header><div><div class="tag">Studio &nbsp; / &nbsp; Memory study 07 · 24 Dec 2026</div>
<h1>Can both reports be true?</h1>
<p>Someone can inspect two objects on Thursday. They cannot be in two disjoint rooms at the same instant. The rule handled this distinction in familiar phrasing. It still missed disagreements in everyday language.</p></div></header><main>
<h2>Where the rule fell short</h2>
<p>Louis inspected the radio mast on Thursday morning. Another report said he never inspected it that Thursday. The reader failed to connect a denial covering the entire day to the narrower morning report.</p>
<table><thead><tr><th>Measurement</th><th>V7</th><th>V7b</th></tr></thead><tbody>
<tr><td>Controlled disputes linked</td><td>1,335 / 1,344</td><td>960 / 960</td></tr>
<tr><td>False links in controls</td><td>0 / 1,344</td><td>0 / 960</td></tr>
<tr><td>Word repetition classifier</td><td>52.2%</td><td>50.0%</td></tr>
<tr><td>Paraphrases changing the link</td><td>9 / 1,344</td><td>0 / 960</td></tr>
<tr><td>Unfamiliar disputes linked</td><td>1 / 10</td><td>14 / 20</td></tr></tbody></table>
<aside><b>Both studies missed their targets.</b> V7b needed 16 of 20 unfamiliar disputes. It raised no false conflicts, but only 7 of 20 controls parsed fully. The two independent sets used different wording and cannot measure a paired improvement.</aside>
<p>Both studies used 32 template clusters. The V7 exact-link rate was 99.3% with a 95% cluster interval of 98.0–100%. Every V7b cluster reached 100% on its controlled cases. The five V7b shortcut probes tied on every example by design.</p>
<p>Swapping trust changed the reader’s choice in every balanced test. Wording alone never changed the choice when the same readings were supplied. These checks isolate belief arithmetic. They say little about how a character would interpret an unfamiliar report.</p>
<nav><a href="#v7b">Second diagnostic</a><a href="#v7">First diagnostic</a></nav>
<input type="checkbox" id="missed" checked> <label for="missed">Only show missed disputes</label>""")
print(*sections)
print("""<footer>Offline synthetic study. All disputed examples present the supporting report first.
Neither test used Claude’s sealed cases. This page reads no private or live data.</footer></main></body></html>""")
