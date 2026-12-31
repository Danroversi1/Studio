import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {isDeepStrictEqual as same} from "node:util";
const root="benchmarks/learning-emergence-v13";
const hash=(content:string|Buffer)=>createHash("sha256").update(content).digest("hex");
const parent="benchmarks/learning-emergence-v12b.snapshot.json";
const files=[root+".md",parent,"scripts/hunch-benchmark.ts","tests/unit/intuition.test.ts",
  ...["intuition","hunch-study","story-time","story-snapshot","story-records"].map(x=>"lib/rehearsal/"+x+".ts")];
const pin={study:"v13",files:Object.fromEntries(files.map(f=>[f,hash(readFileSync(f))]))};
const emit=(o:unknown)=>console.log(JSON.stringify(o,null,2));
async function run(){
  const [mode,...args]=process.argv.slice(2);
  if(args.length || !["pin","score"].includes(mode)) throw Error("Expected pin or score");
  if(mode==="pin") return emit(pin);
  if(!same(pin,JSON.parse(readFileSync(root+".json","utf8")))) throw Error("Registration changed");
  const {runHunchStudy}=await import("../lib/rehearsal/hunch-study");
  const {snapshot}=JSON.parse(readFileSync(parent,"utf8"));
  const study=runHunchStudy(snapshot);
  if(!same(study,runHunchStudy(snapshot))) throw Error("Replay mismatch");
  emit({fingerprint:hash(JSON.stringify(study)),...study});
}
run().catch(e=>{console.error(e.message);process.exitCode=1;});
