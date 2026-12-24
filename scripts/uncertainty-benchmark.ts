// Local read-only study. The pin covers the exact input subset and source
// graph. Verification must finish before the scorer can even be imported.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { isDeepStrictEqual as same } from "node:util";
import type { Setup } from "../lib/rehearsal/uncertainty";

const digest = (value:string|Buffer) => createHash("sha256").update(value).digest("hex");
const root = "benchmarks/learning-emergence-v12";
const sources = [
  root + ".md", "scripts/uncertainty-benchmark.ts",
  ...["uncertainty","uncertainty-score","pressure-decision","launch-pressure","release-charter","learning","silence"]
    .map(name=>"lib/rehearsal/"+name+".ts"),
];
const print = (value:unknown) => console.log(JSON.stringify(value,null,2));

async function main() {
  const [mode,...extra] = process.argv.slice(2);
  if (extra.length || !["pin","score","reasons","table"].includes(mode)) throw Error("mode");
  const {open, reader, world} = JSON.parse(readFileSync(0,"utf8")).setup as Setup;
  const setup = {open,reader,world};
  if (!open.gate.ready || open.gate.safety || !open.charter.exception ||
      open.charter.executive !== reader.id || !world.confirmed.length) throw Error("opening");
  const pin = { experiment:"v12", input:digest(JSON.stringify(setup)),
    files:Object.fromEntries(sources.map(file=>[file,digest(readFileSync(file))])) };
  if (mode === "pin") return print(pin);
  if (!same(pin,JSON.parse(readFileSync(root+".json","utf8")))) throw Error("changed");
  const { runStudy } = await import("../lib/rehearsal/uncertainty-score");
  const { trace } = await import("../lib/rehearsal/uncertainty");
  const study = runStudy(setup);
  if (!same(study,runStudy(setup))) throw Error("replay");
  const fingerprint = digest(JSON.stringify(study));
  const {blocks,pressure} = study;
  if (mode === "score") return print({fingerprint,pressure,blocks});
  if (mode === "reasons") return print({fingerprint, paths:blocks.flatMap(b=>b.rows.map(r=>trace(r.c)))});
  console.table(blocks.map(b=>({...b.arm,...b.summary})));
  console.table(pressure);
  console.log("Only one release opening. The 64 policy draws are sensitivity checks.");
}
main().catch(()=>{
  console.error("Check the v12 command, private Trial 16 input, registration and matched replays.");
  process.exitCode=2;
});
