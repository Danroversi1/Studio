import type { Provenance, StoryView } from "./story-view";

// Schema shared with story_time_as_of. A fact belongs to one project and
// branch per envelope. A receipt never implies permission to disclose it.
export type Time = {day:number;beat:number};
export type Recorded = Time & {revision:number;recordedAt:string};
export type Permission = Recorded & {channel:string;allowed:boolean};
export type Receipt = Recorded & {reader:string; permissions:Permission[]};
export type Fact = Recorded & {
  id:string;source:Provenance;sourceRef:string;text:string;receipts:Receipt[];
};
export type Snapshot = Recorded & {project:string;branch:string;reader:string|null;facts:Fact[]};
export type Scope = Time & {
  project:string;branch:string;reader:string|null;revision?:number;recordedAt?:string;
};
export const endOfDay = 2147483647;
const natural = (n:number) => Number.isSafeInteger(n) && n>=0;
const instant = (s:string) => {
  if(typeof s!=="string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,6})?(Z|[+-]\d\d:\d\d)$/.test(s) ||
      !Number.isFinite(Date.parse(s))) throw Error("Missing archive instant");
  // Preserve Postgres sub-millisecond ordering too.
  return BigInt(Date.parse(s))*1000n + BigInt(((s.match(/\.(\d{1,6})/)?.[1]??"")+"000000").slice(3,6));
};
function ordered(a:Time,b:Time) {
  return natural(a.day) && natural(a.beat) && (a.day<b.day || (a.day===b.day && a.beat<=b.beat));
}
function captured(row:Recorded,cut:Recorded) {
  return ordered(row,cut) && natural(row.revision) && row.revision<=cut.revision &&
    instant(row.recordedAt)<=instant(cut.recordedAt);
}
export function checkedSnapshot(data:unknown, scope:Scope):Snapshot {
  const s = structuredClone(data) as Snapshot;
  if (!s || !scope.project || !scope.branch || !natural(scope.day) || !natural(scope.beat) ||
      s.project!==scope.project || s.branch!==scope.branch || s.reader!==scope.reader ||
      s.day!==scope.day || s.beat!==scope.beat || !natural(s.revision) || !Array.isArray(s.facts) ||
      (scope.revision!==undefined && (!natural(scope.revision) || s.revision>scope.revision)) ||
      (scope.recordedAt && instant(s.recordedAt)>instant(scope.recordedAt))) throw Error("Unexpected story snapshot");
  instant(s.recordedAt);
  const ids = new Set<string>();
  for(const f of s.facts) {
    if (!captured(f,s) || !f.id || ids.has(f.id) || !f.text?.trim() || !f.sourceRef?.trim() ||
        !["documented","approved","emerged","assumption"].includes(f.source) ||
        !Array.isArray(f.receipts) || (s.reader!==null && !f.receipts.length)) throw Error("Invalid story fact");
    ids.add(f.id);
    for(const r of f.receipts) {
      if(!r.reader || (s.reader!==null && s.reader!==r.reader) || !captured(f,r) || !captured(r,s) ||
          !Array.isArray(r.permissions)) throw Error("Invalid observer");
      const channels = new Set<string>();
      for(const p of r.permissions) {
        if(!p.channel || channels.has(p.channel) || typeof p.allowed!=="boolean" || !captured(r,p) ||
            !captured(p,s)) throw Error("Invalid disclosure permission");
        channels.add(p.channel);
      }
    }
  }
  return s;
}

// A post-filter also operates on local point-in-time fixtures. The caller pins
// the history; readers receive no other observers' records or hidden fields.
export function observed(s:Snapshot, scope:Scope & {reader:string}, channel?:string) {
  if(!scope.reader || scope.branch!==s.branch || scope.project!==s.project || !ordered(scope,s) ||
      (s.reader!==null && scope.reader!==s.reader)) throw Error("Foreign history or observer");
  const cut:Recorded = {...scope,recordedAt:scope.recordedAt??s.recordedAt, revision:scope.revision??s.revision};
  if(!natural(cut.revision) || cut.revision>s.revision || instant(cut.recordedAt)>instant(s.recordedAt))
    throw Error("Unpinned record cutoff");
  return s.facts.filter(f=>captured(f,cut)).flatMap(f=>{
    const seen=f.receipts.find(r=>r.reader===scope.reader && captured(r,cut) &&
      (channel===undefined || r.permissions.some(p=>p.channel===channel && p.allowed && captured(p,cut))));
    return seen ? [{ id:f.id,text:f.text,source:f.source,sourceRef:f.sourceRef,
      occurred:{day:f.day,beat:f.beat},received:{day:seen.day,beat:seen.beat} }] : [];
  });
}
export function directorView(s:Snapshot):StoryView {
  if(s.reader!==null || s.branch!=="canon") throw Error("Not a director timeline");
  return {day:s.day,branch:"Canon · revision "+s.revision,warnings:[],
    items:s.facts.map(f=>({day:f.day,label:"Recorded event",detail:f.text,source:f.source,
      ref:f.source==="documented"?f.sourceRef:"Revision "+f.revision+" · recorded "+f.recordedAt.slice(0,10)}))};
}
