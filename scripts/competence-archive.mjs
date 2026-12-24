// Descriptive reads of frozen fictional histories only. No simulator imports.
// These separate examples never form one timeline or a training corpus.
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { strict as assert } from "node:assert";

function archived(suffix, sha) {
  const file = new URL("../benchmarks/learning-emergence-v"+suffix+".json", import.meta.url);
  const content = readFileSync(file);
  assert.equal(createHash("sha256").update(content).digest("hex"), sha);
  return JSON.parse(content.toString("utf8"));
}
const older = archived("11.reasons","1eed5f9d5097f1eea2370458ff75af319f59b4ec7f2ead251db4c81fc3389eed");
const press = archived("12b.paired","5f3e9ba45075ff9a9be16b7269ea9052fa75eddae0cbfe0c967ef0cccbbbb1f5");
const {snapshot} = archived("12b.snapshot","a29296cc518e13bf563fdc05fe1bc2fcf8ca428a18c2902b6b69e194e27bd911");
const hunch = archived("13.paired","f07a3da4b036ec794a8f4fe8d101f55cb0578fb062d759beb6d49b4bc479f431");
assert.equal(snapshot.name,"608-B");
assert.equal(snapshot.basis.kind,"counterfactual");
const calendar = older.rows.filter(r=>r.condition==="seeded").map(r=>{
  const {report,filed,receipt,outcome}=r.lab;
  const proposals=older.traces[r.learning-1].exchanges.filter(e=>
    e.pair==="research" && (e.caller==="visitor" ? e.second : e.first)==="test").map(e=>e.day);
  assert.ok(proposals.includes(filed));
  return {calendar:r.calendar,proposed:proposals[0],report,filed,receipt,outcome};
});
const primary = press.primary.filter(({setting:s})=>s.urgent && s.peer && s.qa);
assert.equal(primary.length,1);
const {path} = primary[0];
const dissemination = snapshot.receipts.filter(r=>r.fact==="sample").map(r=>({
  source:r.source, reader:r.reader, day:r.learned.day, beat:r.learned.beat
}));
const ordinary = press.blocks.filter(b=>!b.urgent && b.qa && b.airtime===.5);
assert.equal(ordinary.length,1);
const profiles=ordinary[0].rows;
const byStage = ["plain","peer"].map(variant=>{
  const published=profiles.filter(r=>r.statement.includes("sample")).length;
  const gap=profiles.filter(r=>!r.statement.includes("sample"));
  const restored=gap.filter(r=>r[variant].answer==="sample").length;
  const absent=profiles.filter(r=>!r[variant].audience.includes("sample"));
  assert.equal(published+restored+absent.length,profiles.length);
  return {variant,published,restored,absent:absent.length,askedAboutInputsInstead:absent.filter(r=>
    r[variant].ask==="reach" && r[variant].answer==="reach").length};
});
const johnny=hunch.blocks.filter(b=>b.role==="Johnny");
const matched=johnny.flatMap(b=>b.rows.flatMap(r=>r.audit.matches));
assert.ok(matched.length && matched.every(m=>m.source==="assumption"));
const output={
  type:"Archive audit only. Separate fictional studies. No new rehearsal or fitted parameters.",
  v11:{calendar,restriction:"One underlying retest. Proposal timing and filing follow the v11 filing rule."},
  v12b:{name:snapshot.name,sampleReceipts:dissemination,
    safety:path.safety.sent,science:path.science.sent,statement:path.statement,question:path.ask,
    answer:path.answer,publicAfter:path.audience,ordinary:{settings:profiles.length,byStage},
    restriction:"One incident. The interview rule, routing costs and permission boundaries were authored."},
  v13:{johnnySituations:new Set(johnny.flatMap(b=>b.rows.map(r=>r.id))).size,
    conditions:johnny.length,priorSources:[...new Set(matched.map(m=>m.source))]},
  eligibility:{
    v11:"No forward channel forecasts, with one reused retest subject.",
    v12b:"A public correction settles no independent laboratory comparison for Johnny.",
    v13:"The histories that match Johnny's probes are authored.",
    eligibleJohnnyFamilies:0,scope:"These archives only. No access to live history."
  }
};
console.log(JSON.stringify(output,null,2));
