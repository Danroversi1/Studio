// A director's projection of receipts already in a run. This never turns the
// cast's possible sources, a partner's thoughts or an unsent plan into facts.
import type { Seed, Run, Step } from "./types";
import { routeProjection } from "./route-watch";

export type Provenance = "documented"|"approved"|"emerged"|"assumption";
export type StoryItem = { day:number; actor?:string; actorId?:string; label:string; detail:string; source:Provenance; ref?:string };
export type StoryView = { day:number; branch:string; warnings:string[]; flagged?:{day:number;actorId:string}[]; items:StoryItem[] };
export const storyBranch = (id?:string) => id ? "Saved " + id.slice(0,8) : "Private preview";

export function datedCue(step: Step) {
  const c = step.cue;
  return !c || !!(step.through && c.date <= step.through && (!c.recorded || c.recorded <= step.through)
    && (!c.earlier || (c.earlier.reached < step.day && c.earlier.date <= step.through)));
}

export function storyView(seed:Seed, run:Run, day:number, branch:string):StoryView {
  const out: StoryView = {day,branch,warnings:[],items:[]};
  const warnings = new Set<string>();
  const names = new Map(seed.actors.map(a=>[a.id,a.name]));
  const name = (id:string) => names.get(id) ?? "Unknown person";
  if (!branch || !Number.isSafeInteger(day) || day<seed.day) {
    out.warnings.push("This day is outside the selected history.");
    return out;
  }
  for(const s of run.steps) {
    if(s.day > day) continue;
    const warn = () => {
      warnings.add("Day "+s.day+" · A source or receipt could not be placed in this history. It was left out.");
      (out.flagged??=[]).push({day:s.day,actorId:s.actor});
    };
    if(!Number.isSafeInteger(s.day) || s.day < seed.day || !names.has(s.actor)) { warn(); continue; }
    const add = (label:string,detail:string,source:Provenance="emerged",ref?:string) => {
      out.items.push({day:s.day,actor:name(s.actor),actorId:s.actor,label,detail,source,...(ref && {ref})});
    };
    for(const b of s.directorBeats ?? []) {
      if(b.day!==s.day || !b.actors.includes(s.actor)) { warn(); continue; }
      add("Director event",b.text,"assumption");
    }
    const c = s.cue;
    if(c) {
      if(!datedCue(s)) warn();
      else if(!c.recorded && c.type==="Report") {
        add("Report in an earlier record",c.title,"assumption","Publication "+c.date);
        warnings.add("This saved report has no separate archive date. Its availability cannot be independently verified.");
      } else if(c.id && c.recorded) {
        add(c.type,c.title,"documented","Published "+c.date+" · recorded "+c.recorded);
      } else warn();
    }
    if(s.survey) {
      if(!s.through || s.survey.date>s.through) warn();
      else add("Survey",s.survey.theme+" · "+s.survey.trend,"documented",s.survey.source+" · "+s.survey.date);
    }
    for(const entry of [...s.inbox??[],...s.feedback??[],...s.notices??[]]) {
      const from = "from" in entry ? entry.from : entry.sender;
      if(!names.has(from) || !Number.isSafeInteger(entry.sent) || entry.sent>s.day) { warn(); continue; }
      add("Received from "+name(from),entry.text,"emerged","Sent on Day "+entry.sent);
    }
    for(const r of s.labReplies??[]) add("Lab reply received",r.text);
    for(const r of s.observations??[]) {
      if(r.actor!==s.actor || r.day!==s.day || r.actionDay>r.day) { warn(); continue; }
      add("Observed consequence",r.text,"emerged","Choice on Day "+r.actionDay);
    }
    const route = routeProjection(seed,s,name);
    for(const action of route.actions) add("Action",action);
    if(route.plan) add("Plan",route.plan);
    for(const lesson of route.lessons) add("Lesson",lesson);
  }
  for(const scene of run.scenes) {
    if(scene.day < seed.day || scene.day>day || !Number.isSafeInteger(scene.day)) continue;
    for(const r of scene.readings) {
      if(![scene.left,scene.right].includes(r.observer) || ![scene.left,scene.right].includes(r.target)
        || !names.has(r.observer) || !names.has(r.target) || r.target===r.observer ||
        (r.sourceDay!==undefined && r.sourceDay>scene.day)) {
        (out.flagged??=[]).push({day:scene.day,actorId:r.observer});
        warnings.add("Day "+scene.day+" · An encounter reading had no matching observer or earlier source.");
        continue;
      }
      out.items.push({day:scene.day,actor:name(r.observer),actorId:r.observer,source:"emerged",
        label:"Expectation about "+name(r.target),detail:r.update});
    }
  }
  out.items.sort((a,b)=>a.day-b.day);
  out.warnings = [...warnings];
  return out;
}
