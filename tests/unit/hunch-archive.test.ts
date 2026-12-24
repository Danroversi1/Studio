import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {spawnSync} from "node:child_process";
import {runHunchStudy,trial} from "../../lib/rehearsal/hunch-study";

const parent=JSON.parse(readFileSync("benchmarks/learning-emergence-v12b.snapshot.json","utf8")).snapshot;
test("v13 archived score repeats from the registered source graph and original fictional parent",()=>{
  const result=spawnSync(process.execPath,["--import","tsx","scripts/hunch-benchmark.ts","score"],
    {encoding:"utf8",maxBuffer:2*1024*1024});
  assert.equal(result.status,0,result.stderr);
  assert.equal(result.stdout,readFileSync("benchmarks/learning-emergence-v13.paired.json","utf8"));
  assert.equal(JSON.parse(result.stdout).fingerprint,"28391bc30d191065a7bd8ecff9b0747baebab53b5f2c5bfb1a6923b1238295e1");
  assert.throws(()=>trial({...parent,branch:"other"},"Johnny",0,"normal"),/Unpinned/);
});
test("director can trace a feeling without its episode leaking into anyone else's choice",()=>{
  const {blocks}=runHunchStudy(parent);
  assert.equal(blocks.length,18);
  for(const {arm,role,summary,rows} of blocks) {
    assert.equal(rows.length,10);
    assert.equal(summary.checks+summary.act+summary.dismiss,10);
    assert.equal(summary.right+summary.wrong+summary.quiet,10);
    for(const row of rows) {
      assert.ok(Math.abs(row.audit.drift)<=.2);
      assert.ok(row.audit.matches.every(m=>m.learned.day<46 &&
        (m.sourceRef.startsWith("v13/"+role+"/") || (role==="Newscaster" && m.sourceRef==="608-B/interview"))));
      if(arm==="noFeedback") assert.deepEqual([row.signal,row.audit.matches,row.move],[null,[],"dismiss"]);
      if(arm==="fixedTrust") assert.equal(row.audit.drift,0);
    }
  }
  const tv=blocks.filter(b=>b.role==="Newscaster");
  assert.equal(tv.find(b=>b.arm==="normal")!.summary.checks,0);
  const questions=tv.find(b=>b.arm==="pressure")!.rows.filter(r=>r.move==="check");
  assert.deepEqual(questions.map(r=>r.correct),[true,false,true]);
});
