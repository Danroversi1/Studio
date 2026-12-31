// Offline reader. The expected snapshot hash comes from a trusted manifest,
// never from an individual scene, character, prompt or candidate fact.
import { createHash } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { preflight, type History, type Moment } from "./story-time";

type Point = { day:number; beat:number; id:string };
export type Receipt = History & {
  fact:string; source:string; happened:Point; learned:Point; reader:string;
};
export type StorySnapshot = History & {
  basis: { kind:"counterfactual"; registration:string; premise:string } |
    { kind:"canon"; revision:string };
  name:string; asOf:Point; events:readonly Moment[]; receipts:Receipt[];
};
export const hashSnapshot = (s:StorySnapshot) =>
  createHash("sha256").update(JSON.stringify(s)).digest("hex");

export function openSnapshot(input:StorySnapshot,
  expected:History & { hash:string; kind:StorySnapshot["basis"]["kind"] }) {
  const s = structuredClone(input);
  if (!s.name?.trim() || s.project !== expected.project || s.branch !== expected.branch ||
      s.basis.kind !== expected.kind || hashSnapshot(s) !== expected.hash)
    throw Error("Unpinned story snapshot");
  if (s.basis.kind === "counterfactual" ? !s.basis.registration?.trim() || !s.basis.premise?.trim()
      : s.basis.kind !== "canon" || !s.basis.revision?.trim()) throw Error("Missing story source");
  preflight(s,s.events);
  const index = (point:Point) => {
    const i = s.events.findIndex(e=>e.id===point?.id && e.day===point.day && e.beat===point.beat);
    if (i < 0) throw Error("Unrecognized moment");
    return i;
  };
  const last = index(s.asOf);
  if (last !== s.events.length-1) throw Error("Future event in snapshot");
  for (const r of s.receipts) {
    if (r.project !== s.project || r.branch !== s.branch || !r.reader?.trim() || !r.source?.trim() ||
        !r.fact?.trim() || index(r.happened)>index(r.learned)) throw Error("Invalid fact provenance");
  }
  // A character receives a copy of only their history up to this exact beat.
  function view(reader:string, point:Point) {
    const through = index(point);
    const allowed = s.receipts.filter(r=>r.reader===reader && index(r.learned)<=through);
    function read(candidate:Receipt) {
      const matched = allowed.find(r=>isDeepStrictEqual(r,candidate));
      if (!matched) throw Error("Unavailable evidence for " + reader + " at " + point.id);
      return structuredClone(matched);
    }
    return {heading:"As of story day "+point.day+" · Branch "+s.name+" · "+s.basis.kind,
      receipts:structuredClone(allowed),read};
  }
  return { view };
}
