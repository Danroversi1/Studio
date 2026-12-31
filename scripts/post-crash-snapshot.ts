// Post-study projection for director review. It neither reruns v12b nor
// represents a snapshot of a live Studio project.
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { hashSnapshot, openSnapshot, type Receipt, type StorySnapshot } from "../lib/rehearsal/story-snapshot";
import type { study } from "../lib/rehearsal/post-crash";

const { fingerprint, ...result } = JSON.parse(
  readFileSync("benchmarks/learning-emergence-v12b.paired.json","utf8")
) as ReturnType<typeof study> & {fingerprint:string};
if (fingerprint !== "528cf3e5a25b6b32f43b31f544d237401e2279d1f9cec203cc591c1ced095834" ||
    createHash("sha256").update(JSON.stringify(result)).digest("hex")!==fingerprint)
  throw Error("Unexpected study");
const primary = result.primary.find(p=>p.setting.urgent && p.setting.peer && p.setting.qa)!;
const {plan:events,entries} = primary.path.ledger;
const {project,branch} = events[0];
function point(id:string) {
  const m = events.find(x=>x.id===id);
  if (!m) throw Error("Missing occurrence");
  return {id,day:m.day,beat:m.beat};
}
const receipts:Receipt[] = [];
for (const entry of entries) {
  if (entry.at.project!==project || entry.at.branch!==branch) throw Error("Crossed histories");
  if (entry.kind.startsWith("clearance/")) continue; // permission alone teaches nothing
  if (!["witness","received","public"].includes(entry.kind)) throw Error("Unexpected event");
  for (const fact of entry.facts) {
    const learned = point(entry.at.id);
    const origin = entry.kind==="witness" ? learned :
      receipts.find(r=>r.reader===entry.from && r.fact===fact)?.happened;
    if (!origin) throw Error("Missing origin");
    receipts.push({ project,branch,reader:entry.to,fact,happened:origin,learned,
      source:entry.from+"/"+entry.at.id });
  }
}
const snapshot:StorySnapshot = { project,branch,name:"608-B",
  basis:{kind:"counterfactual",registration:"cc8eaf05f8906015b41dcf43a978a42beb195b52",
    premise:"Post-crash press deadline, public critique available, methods cleared for interview. Relative story days."},
  asOf:point("interview"),events,receipts };
const hash = hashSnapshot(snapshot);
openSnapshot(snapshot,{project,branch,hash,kind:"counterfactual"});
console.log(JSON.stringify({hash,snapshot},null,2));
