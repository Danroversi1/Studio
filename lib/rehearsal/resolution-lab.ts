// One offline filing rule. The exposure and the outward act are distinct.
// No watcher is added to #33's readings and no private goal files a request.
import { isDeepStrictEqual as same } from "node:util";
import { days } from "./horizon-world";
import { retestCalendar } from "./retest-schedule";
import { retests, type RetestRequest } from "./retests";
import type { World } from "./route-play";
import type { Performance } from "./route-experience";
import type { Seed } from "./types";

export const conditions = ["seeded","conclusive","inconclusive","no-reply"] as const;
export type Condition = typeof conditions[number];
type Filing = { actor:string; concern:string; partner:string; report:number; request:RetestRequest };

export function filing(w: World, acts: Performance[]): Filing | undefined {
  const frame = w.openings.find(o => o.frame.kind === "research")?.frame;
  const checks = w.objectives.filter(([,a]) => a === "independent");
  if (!frame || checks.length !== 1) throw Error("Ambiguous research question");
  const actor = frame.hub, partner = frame.other, concern = checks[0][0];
  const reports = w.steps.filter(s => s.actor === actor && s.cue?.type === "Report" &&
    s.cue.concern === concern && s.goal?.concern === concern && s.goal.tactic === "verify" &&
    s.cue.angle && s.cue.id.trim() && s.through && s.through <= w.seed.today && s.cue.date <= s.through &&
    w.seed.exposures.some(e => e.actor === actor && e.day === s.day && e.through === s.through &&
      e.cues.some(c => c.id === s.cue!.id && c.type === "Report" && c.angle === s.cue!.angle &&
        c.date === s.cue!.date && c.concern === concern)));
  if (reports.length > 1) throw Error("Ambiguous version");
  if (!reports.length) return;
  const { day:report, cue } = reports[0];
  const test = acts.find(a => a.actor === actor && a.partner === partner && a.concern === concern &&
    a.kind === "research" && a.move === "test" && a.day >= report && a.day <= days &&
    w.steps.some(s => s.actor === actor && s.day === a.day && s.goal?.concern === concern) &&
    acts.some(b => b.day === a.day && b.kind === "research" && b.actor === partner &&
      b.partner === actor && b.role !== a.role));
  if (!test) return;
  const subject = cue!.id, day = test.day;
  return { actor, partner, concern, report, request:{ actor, day, subject,
    id:JSON.stringify(["request",actor,day,subject]) } };
}

// The granted-slot potential turnaround is hidden when capacity was denied.
// Copy the exact private channel function for the matched interventions only.
// The registration checks this copy. The seeded result always uses retests().
const version = "blind-retest-v1";
function draw(seed: string, subject: string, channel: string, bins: number, actor?: string) {
  let h = 2166136261;
  for (const ch of JSON.stringify([version, seed, subject, channel, actor])) {
    h = Math.imul(h ^ ch.codePointAt(0)!, 16777619);
  }
  return Math.floor(((h >>> 0) / 4294967296) * bins);
}

export type Delivery = { day:number; actor:string; request:string;
  result:"consistent" | "different" | "declined" | "inconclusive" };
export type Study = { condition:Condition; filed?:Filing; delivery?:Delivery };

export function schedule(seed: Seed, filed: Filing | undefined, condition: Condition): Study {
  if (!conditions.includes(condition)) throw Error("Unknown comparison");
  if (!filed) return { condition };
  const { request, actor } = filed;
  if (actor !== request.actor || request.day < filed.report || seed.day !== 1) throw Error("Unlinked filing");
  const calendar = retestCalendar(seed);
  const [actual] = retests(calendar,seed.day,[request],undefined,undefined,days);
  const { subject } = request;
  const ready = request.day + 2 + draw(calendar,subject,"lab",4);
  const received = ready + draw(calendar,subject,"delivery",3,actor);
  const usable = draw(calendar,subject,"behavior",2) ? "different" : "consistent";
  const address = { actor, request:request.id };
  const [reply] = actual.deliveries;
  if (reply && (reply.actor !== actor || reply.request !== request.id ||
      actual.status !== "declined" && (actual.resolvedDay !== ready || reply.day !== received ||
        actual.status !== "inconclusive" && actual.status !== usable))) throw Error("Lab calendar drift");
  let delivery: Delivery | undefined;
  if (condition === "seeded") {
    if (reply && actual.status !== "pending") delivery = { ...address,day:reply.day,result:actual.status };
  } else if (condition !== "no-reply" && received <= days) {
    delivery = { ...address,day:received,result:condition === "conclusive" ? usable : "inconclusive" };
  }
  return { condition, filed, delivery };
}

export function verifyStudy(w: World, acts: Performance[], study: Study) {
  if (!same(schedule(w.seed,filing(w,acts),study.condition),study))
    throw Error("Changed filing or private delivery");
}

export function closes(study: Study) {
  const d = study.delivery;
  return d && (d.result === "consistent" || d.result === "different") ? d.day : undefined;
}

export function timeline(study: Study) {
  const day = closes(study);
  return { report:study.filed?.report, filed:study.filed?.request.day, receipt:study.delivery?.day,
    outcome:study.delivery?.result ?? (study.filed ? "no reply" : "no filing"),
    closed:day, firstEligibleDay:day !== undefined && day < days ? day+1 : undefined };
}
