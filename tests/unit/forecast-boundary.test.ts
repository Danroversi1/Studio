import test from "node:test";
import assert from "node:assert/strict";
import {readdirSync,readFileSync} from "node:fs";
import {forecastTrust} from "../../lib/rehearsal/forecast-trust";

// Registered v13 code is hash-pinned. Its two stress knobs and authored
// cues must remain confined to the original experiment and replay.
test("no new consumers of v13 pressure, authored cues or study code",()=>{
  const allowed=new Set(["lib/rehearsal/hunch-study.ts","scripts/hunch-audit.ts","scripts/hunch-benchmark.ts",
    "tests/unit/intuition.test.ts","tests/unit/hunch-archive.test.ts","tests/unit/hunch-audit.test.ts","tests/unit/forecast-boundary.test.ts"]);
  for(const root of ["app","components","lib","scripts","tests"]) {
    for(const path of readdirSync(root,{recursive:true,encoding:"utf8"})) {
      const file=root+"/"+path.replaceAll("\\","/");
      if(allowed.has(file) || !/\.[mc]?[jt]sx?$/.test(file)) continue;
      const code=readFileSync(file,"utf8");
      assert.doesNotMatch(code,/["'][^"'\n]*\/(?:intuition|hunch-study|hunch-benchmark|hunch-audit)(?:\.[mc]?[jt]sx?)?["']/,file);
    }
  }
});

test("trust scores conviction, leaves abstention alone and never clips reported Brier",()=>{
  assert.deepEqual(forecastTrust(0,0),{trust:.5,brier:null});
  assert.equal(forecastTrust(1,.25).trust,.5);
  assert.ok(forecastTrust(1,.99**2).trust<forecastTrust(1,.51**2).trust);
  assert.ok(forecastTrust(1,.01**2).trust>forecastTrust(1,.49**2).trust);
  assert.deepEqual(forecastTrust(100,100),{trust:.3,brier:1});
  assert.deepEqual(forecastTrust(100,0),{trust:.7,brier:0});
  for(const [n,loss] of [[1,NaN],[1,1.01],[-1,0],[.1,0]]) assert.throws(()=>forecastTrust(n,loss));
});
