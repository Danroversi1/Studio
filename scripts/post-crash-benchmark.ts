// Offline only. Validate the full manifest before loading the scoring function.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { isDeepStrictEqual as same } from "node:util";
const hash = (v:string|Buffer) => createHash("sha256").update(v).digest("hex");
const prefix = "benchmarks/learning-emergence-v12b";
const files = [prefix + ".md", "scripts/post-crash-benchmark.ts","tests/unit/story-time.test.ts",
  ...["story-time","post-crash","uncertainty","pressure-decision","launch-pressure",
    "release-charter","learning","silence"].map(x=>"lib/rehearsal/"+x+".ts")];
const manifest = { study:"v12b", files:Object.fromEntries(files.map(f=>[f,hash(readFileSync(f))])) };
const emit = (o:unknown)=>console.log(JSON.stringify(o,null,2));
async function main() {
  const [mode,...more] = process.argv.slice(2);
  if (more.length || !["pin","score"].includes(mode)) throw Error("Expected pin or score");
  if (mode==="pin") return emit(manifest);
  if (!same(manifest,JSON.parse(readFileSync(prefix+".json","utf8")))) throw Error("Registration drift");
  const { study } = await import("../lib/rehearsal/post-crash");
  const result = study();
  if (!same(result,study())) throw Error("Replay drift");
  emit({fingerprint:hash(JSON.stringify(result)),...result});
}
main().catch(e=>{console.error(e.message);process.exitCode=1;});
