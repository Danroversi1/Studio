import { isDeepStrictEqual as same } from "node:util";
import { enact } from "./aftermath";
import { days } from "./horizon-world";
import { witnessedRequests } from "./retest-schedule";
import { closes, type Study } from "./resolution-lab";
import type { World } from "./route-play";

export type ResolutionWorld = World & { study: Study };

// Replay the ordinary engine chronologically. Only at the end of a real
// delivery day can the addressee retire the check on this private clone.
export function project(w: World, study: Study): ResolutionWorld {
  const closed = closes(study), copy = structuredClone(w.seed);
  let seen = false;
  const { path } = enact(copy,{ learning:false, elapsedDays:days, audit:{ decisions:[], lessons:[] },
    recordEncounter() {},
    playAppointment(_path,steps) {
      const d = study.delivery;
      if (!d || steps[0]?.day !== d.day) return;
      const filing = study.filed;
      const check = copy.actors.find(a => a.id === d.actor)?.concerns.find(c => c.id === filing?.concern);
      if (seen || !filing || !check || d.actor !== filing.actor || d.request !== filing.request.id ||
          d.day <= filing.request.day || !steps.some(s => s.actor === d.actor))
        throw Error("Unaddressed result");
      seen = true;
      if (closed !== undefined) check.intensity = 0;
    },
  });
  const prefix = (x: World["steps"]) => x.filter(s => s.day <= (closed ?? days));
  if (seen !== !!study.delivery || path.steps.length !== w.steps.length ||
      !same(prefix(w.steps),prefix(path.steps))) throw Error("Changed pre-delivery history");
  if (witnessedRequests(w.seed,path,undefined,days).length) throw Error("Unexpected native lab filing");
  if (closed !== undefined && path.steps.some(s => s.day > closed && s.actor === study.filed!.actor &&
      s.goal?.concern === study.filed!.concern)) throw Error("Resolved concern still winning");
  // Preserve original actor records for earlier days. The route layer checks
  // the same end-of-day boundary separately for replies and intentions.
  return { ...w, steps:path.steps, study };
}

export function finished(w: ResolutionWorld, actor:string, concern:string, day:number) {
  const { filed } = w.study;
  return !!filed && filed.actor === actor && filed.concern === concern && day > (closes(w.study) ?? days);
}
