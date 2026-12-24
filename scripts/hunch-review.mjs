// node scripts/hunch-review.mjs > Emergence-v13-Intuition.html
// Portable offline director view, rendered from the registered score only.
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { strict as assert } from "node:assert";
const {fingerprint,...study}=JSON.parse(readFileSync("benchmarks/learning-emergence-v13.paired.json","utf8"));
assert.equal(fingerprint,"28391bc30d191065a7bd8ecff9b0747baebab53b5f2c5bfb1a6923b1238295e1");
assert.equal(createHash("sha256").update(JSON.stringify(study)).digest("hex"),fingerprint);
const data=study.blocks;
const profiles={
  Johnny:["He trusts the result that needs checking.",
    "Four reassuring memories match an uneven result. Johnny trusts it at both stress levels. The stress rules amplify that feeling. The scenario specifies a later discrepancy.",
    "What would it take for him to ask someone else to check his work?",
    "A later test exposed a discrepancy.","The later check revealed no discrepancy.",9],
  Marie:["She asks this time. He doesn’t cancel.",
    "He changes the time, something interrupts, and the answer is conditional. Under pressure she checks. In this version the evening is never cancelled.",
    "Can she ask again without sounding like she’s already made up her mind?",
    "The plan was cancelled.","There was no cancellation.",2],
  Newscaster:["The question she nearly let go.",
    "A number arrives without its scope. She feels something is missing. Under pressure, she checks. In another version she checks and finds no missing qualification.",
    "Does she use her last question on the number, or on the person defending it?",
    "A missing qualification was confirmed.","No further qualification was confirmed.",1]
};
const moments=JSON.parse(readFileSync("benchmarks/v13-review/moments.json","utf8"));
assert.deepEqual(moments,Object.entries(profiles).map(([role,p])=>({
  role,probe:p[5],day:46,parent:"608-B",source:"assumption",label:"Experimental assumption"
})));
const labels={normal:"Normal stress",pressure:"High stress",loudOnly:"Louder feelings only",broadOnly:"Wider matching only",fixedTrust:"Trust held at 0.50",noFeedback:"Feedback withheld"};
const words={
  uniform:"identical results",repeated:"repeat runs","same-input":"one input",independent:"independent checks",split:"mixed results","missing-control":"missing control",
  conditional:"conditional reply","changed-time":"time changed","no-time":"no specific time",confirmed:"confirmed plan",specific:"specific details",interrupted:"interruption",
  aggregate:"aggregate figure","scope-missing":"scope unspecified","verb-shift":"change of verb",pause:"a pause",direct:"direct answer"
};
function render(data,profiles,labels,words,role,arm,id){
  const [title,intro,question,adverse,favorable,opening]=profiles[role];
  const list=data.filter(d=>d.role===role);
  const b=list.find(d=>d.arm===arm), s=b.summary;
  const r=b.rows[id-1],normal=list[0].rows[id-1],urgent=list[1].rows[id-1];
  const pct=n=>Math.round(n*100)+"%";
  const strength=v=>v.signal?v.signal.strength.toFixed(2):"—";
  const feeling=v=>v.signal?(v.signal.feeling==="unease"?"Unease":"Trust"):"No signal";
  const move=v=>v.move==="act"?"Act on it":v.move==="check"?"Seek evidence":v.signal?"Let it pass":"No hunch to act on";
  const result=v=>v.correct===null?"Quiet":v.correct?"Right":"Wrong";
  const color=v=>v.correct===null?"gray":v.correct?"green":"rust";
  const example=(v,label)=>'<div><span class="caps">'+label+'</span><strong>'+feeling(v)+' '+strength(v)+'</strong>'+move(v)+'</div>';
  return '<section class="lead"><div><div class="caps teal">Experimental assumption &nbsp; / &nbsp; '+role+' &nbsp; · &nbsp; Example '+opening+'</div><h1>'+title+'</h1><p>'+intro+'</p></div>'+
    '<aside><div class="caps">For the director</div><em>'+question+'</em><button data-id="'+opening+'">See example '+opening+' →</button></aside></section>'+
    '<section><div class="sectionTitle"><h2>Ten possible moments</h2><label>Condition <select id="arm">'+Object.entries(labels).map(([k,v])=>'<option value="'+k+'" '+(arm===k?'selected':'')+'>'+v+'</option>').join('')+'</select></label></div>'+
    '<div class="stats">'+s.right+' right &nbsp; / &nbsp; '+s.wrong+' wrong &nbsp; / &nbsp; '+s.quiet+' quiet &nbsp; · &nbsp; '+s.checks+' checks for evidence</div>'+
    '<div class="grid">'+b.rows.map(v=>'<button data-id="'+v.id+'" class="pick '+color(v)+'" aria-pressed="'+(v.id===id)+'"><b>'+String(v.id).padStart(2,"0")+'</b>'+result(v)+'</button>').join('')+'</div>'+
    '<p class="hint">Select a moment. Right and wrong describe the feeling, even when the character ignores it. Quiet means no hunch.</p></section>'+
    '<section class="detail"><span class="caps teal">'+role+' &nbsp; / &nbsp; '+labels[arm]+' &nbsp; / &nbsp; '+String(id).padStart(2,"0")+'</span><h2>'+r.features.map(f=>words[f]).join(' · ')+'</h2>'+
    '<div class="pair">'+example(r,"Selected condition")+'<div><span class="caps">Later outcome · authored</span><strong class="'+color(r)+'">'+result(r)+'</strong>'+(r.adverse?adverse:favorable)+'</div></div>'+
    '<div class="pair compare">'+example(normal,"Normal stress")+example(urgent,"High stress")+'</div>'+
    '<p class="hint">Strength runs from 0 to 0.95. It represents how strongly the feeling registers, not the likelihood of being right.</p>'+
    '<details><summary>Director only · What contributed to this feeling?</summary>'+
    '<p>The character receives only a feeling and its strength. This audit shows '+r.audit.matches.length+' matching memories out of '+r.audit.resolved+' resolved episodes. Trust in the gut is '+r.audit.trust.toFixed(2)+' from a starting value of 0.50, with '+r.audit.scored+' earlier predictions scored.</p>'+
    (r.audit.matches.length?'<table><thead><tr><th>Observed</th><th>Resolved</th><th>Feeling</th><th>Similarity</th><th>Source</th></tr></thead><tbody>'+r.audit.matches.map(m=>'<tr><td>Day '+m.observed.day+'</td><td>Day '+m.learned.day+'</td><td>'+m.feeling+'</td><td>'+pct(m.similarity)+'</td><td>'+(m.source==="emerged"?"608-B":"Assumed")+'</td></tr>').join('')+'</tbody></table>':'<p>No eligible episode matched. The policy received no signal.</p>')+
    '<p>Two or more similar memories must point far enough in one direction before a feeling registers. The director can see where it came from. Nobody can pass it on as a fact.</p></details></section>'+
    '<details class="panel"><summary>All six conditions · '+role+'</summary><table><thead><tr><th>Condition</th><th>Right</th><th>Wrong</th><th>Quiet</th><th>Checks</th><th>Error</th></tr></thead><tbody>'+list.map(d=>'<tr><td>'+labels[d.arm]+'</td>'+["right","wrong","quiet","checks","brier"].map(k=>'<td>'+d.summary[k]+'</td>').join('')+'</tr>').join('')+'</tbody></table><p>Error is the mean squared error across all ten examples. Lower is better. A constant 50% forecast scores 0.25.</p></details>';
}
const style=`
*{box-sizing:border-box}body{margin:0;background:#f8f7f1;color:#182d2a;font:16px/1.45 system-ui,sans-serif}main{max-width:1030px;margin:auto;padding:32px 42px 50px}header,nav,.sectionTitle{display:flex;align-items:center;justify-content:space-between;gap:16px;flex-wrap:wrap}header{padding:0 0 18px;border-bottom:2px solid #182d2a}header strong{letter-spacing:.28em;font-size:14px}nav{justify-content:start;padding:20px 0 6px;gap:5px}.caps,header span,.pick{font:12px/1.4 ui-monospace,monospace;letter-spacing:.06em;text-transform:uppercase}.teal,.green{color:#06614d}.rust{color:#a43826}.gray{color:#606661}button,select{font:inherit;color:inherit;background:transparent;border:1px solid #c6d0c7;border-radius:4px;cursor:pointer;padding:8px 13px}button:hover,select:hover{background:#e1e9e1}button:focus-visible,select:focus-visible{outline:3px solid #1f7983;outline-offset:3px}nav button[aria-pressed=true]{color:white;background:#16493e;border-color:#16493e}
.lead{display:grid;grid-template-columns:1.75fr 1fr;gap:38px;align-items:center;padding:28px 0 32px}.lead p{font-size:18px;margin:14px 0 0}h1,h2,em{font-family:Georgia,serif;font-weight:400}h1{font-size:clamp(34px,4.7vw,53px);letter-spacing:-.035em;line-height:1.07;margin:11px 0}h2{font-size:29px;line-height:1.15;margin:6px 0 13px}aside{background:#e3eee6;padding:22px}em{display:block;font-size:21px;line-height:1.35;margin:11px 0 16px}aside button{border:0;border-bottom:1px solid;border-radius:0;font-size:14px;padding:3px 0}.sectionTitle{border-top:1px solid #92a59b;padding-top:22px}label,.hint,footer,.stats{font-size:14px;color:#4a6059}select{margin-left:7px;background:#fffefb}.grid{display:grid;grid-template-columns:repeat(10,1fr);gap:6px;margin:15px 0 0}.pick{letter-spacing:0;font-size:11px;padding:9px 0;border-color:#ccd4d0}.pick b{display:block;font-weight:normal;font-size:18px;padding-bottom:4px}.pick[aria-pressed=true]{border-color:currentColor;box-shadow:inset 0 0 0 1.5px;background:white}.hint{margin:11px 0 0}.detail,.panel{background:#fffefa;border:1px solid #d7ded7;padding:24px;margin-top:20px}.detail h2:first-letter{text-transform:uppercase}.pair{display:grid;grid-template-columns:1fr 1fr;gap:20px;margin-top:19px}.pair>div{border-left:2px solid #577d6f;padding-left:15px}.pair strong{display:block;font-size:21px;font-weight:550}.compare{border-top:1px solid #dde1dd;padding-top:17px}.compare strong{font-size:16px}details{margin-top:18px;overflow:auto}summary{cursor:pointer;font-weight:600}table{border-collapse:collapse;width:100%;font-size:14px;margin:15px auto}td,th{text-align:left;border-bottom:1px solid #ddd;padding:8px}footer{margin-top:26px;border-top:1px solid;padding:16px 0}
@media(max-width:690px){main{padding:20px 14px}nav button{font-size:14px;padding:8px 9px}.lead{display:block;padding-top:20px}.lead p{font-size:16px}aside{margin-top:16px}.grid{grid-template-columns:repeat(5,1fr)}.pair{font-size:14px;gap:10px}.detail,.panel{padding:15px}.pair>div{padding-left:8px}h2{font-size:24px}label{margin-bottom:10px}.sectionTitle{gap:0}select{max-width:180px}td,th{font-size:12px;padding:6px 4px}}
@media print{body{background:white}button{break-inside:avoid}main{padding:0}.detail,aside{break-inside:avoid}}
`;
const view=(role,arm,id)=>render(data,profiles,labels,words,role,arm,id);
for(const b of data) for(const row of b.rows) {
  const page=view(b.role,b.arm,row.id);
  assert.ok(!page.includes("undefined")&&!page.includes("NaN") && page.includes('data-id="'+row.id+'" class="pick '));
  assert.equal((page.match(/aria-pressed="true"/g)||[]).length,1);
}
const init="Johnny";
const json=JSON.stringify({data,profiles,labels,words}).replaceAll("<","\\u003c");
const script=`const {data,profiles,labels,words}=${json};
${render.toString()}
let role="Johnny",arm="pressure",id=9;
const out=document.getElementById("content");
function show(){for(const el of document.querySelectorAll("[data-role]"))el.setAttribute("aria-pressed",String(el.dataset.role===role));out.innerHTML=render(data,profiles,labels,words,role,arm,id)}
document.addEventListener("click",event=>{
 const b=event.target.closest("button");if(!b)return;
 if(b.dataset.role){role=b.dataset.role;id=profiles[role][5];show()}
 if(b.dataset.id){id=Number(b.dataset.id);show();document.querySelector(".pick[aria-pressed=true]").focus({preventScroll:true});document.querySelector(".detail").scrollIntoView({block:"nearest"})}
});
document.addEventListener("change",event=>{if(event.target.id==="arm"){arm=event.target.value;show();document.getElementById("arm").focus({preventScroll:true})}});`;
console.log(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Emergence · Intuition · v13</title><style>${style}</style></head><body><main>
<header><strong>EMERGENCE</strong><span>Day 46 · From branch 608-B · V13 / Offline fiction</span></header>
<nav aria-label="Character">${Object.keys(profiles).map(role=>'<button data-role="'+role+'" aria-pressed="'+(role===init)+'">'+role+'</button>').join('')}</nav>
<div id="content" aria-live="polite">${view(init,"pressure",9)}</div>
<footer><b>Research review · Alternative fictional scenarios</b><p>These ten situations per person are alternatives. The histories, cue labels, later outcomes, costs and stress settings are authored. The earlier public statement and its clarification come from the fictional 608-B study. The signal, its strength and the choice are computed. These alternative outcomes were never returned to the characters in v13. No one learned from the ten examples. A hunch is never proof. None of these scenes has been approved.</p><p>High stress widens matching and makes feelings louder. The other settings isolate each change, hold trust at its starting level, or remove feedback. All results are saved locally. Choosing an example makes no model call.</p></footer>
</main><script>${script}</script></body></html>`);
