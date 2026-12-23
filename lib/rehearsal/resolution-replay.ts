// Separate diagnostics. No scheduling, timing or attendance result earns a
// route vote. A late delivery cannot explain an evening already attended.
import { isDeepStrictEqual as same } from "node:util";
import { witnessed, type Evening } from "./evening-evidence";
import { keyOf } from "./route-experience";
import { playResolution, reviewKey, type Arm } from "./resolution-play";
import { closes } from "./resolution-lab";
import type { ResolutionWorld } from "./resolution-world";

const arrival = (a: Arm) => a.visits.find(v => v.act === "attended")?.day ?? null;

function choice(e: Evening, actor: string) {
  const c = e.choices.find(x => x.actor === actor);
  if (!c) throw Error("Missing evening decision");
  return { move:c.move, reason:c.reason, outcome:witnessed(e) };
}

function prefix(a: Arm, day: number) {
  return [a.choices.filter(c => c.act.day < day), a.receipts.filter(r => r.day < day),
    a.evenings.filter(e => e.day < day), a.decisions.filter(c => c.day < day),
    a.log.filter(c => c.day < day), a.visits.filter(v => v.day < day)];
}

function afterResult(w: ResolutionWorld, on: Arm, actor: string, closed: number) {
  // Remove application of this actor's cancellation costs only after receipt.
  // Prior actions, the partner's learning and the shared budget are intact.
  const suppressed = playResolution(w,true,{ suppressAfter:{ actor,day:closed } });
  const due = on.evenings.find(e => e.day > closed);
  if (!due) {
    if (!same(on,suppressed)) throw Error("Changed history without an opportunity");
    return { finding:"no later booking" };
  }
  const { day } = due;
  const plan = due.slot.booking.plans.find(a => a.actor === actor)!;
  const match = (arm:Arm) => {
    const event = arm.evenings.find(e => e.day === day);
    if (!event || !same(prefix(on,day),prefix(arm,day)) || !same(event.slot,due.slot) ||
        !same(due.choices.find(x => x.actor !== actor),event.choices.find(x => x.actor !== actor)))
      throw Error("Unmatched evening");
    return choice(event,actor);
  };
  const actual = choice(due,actor), without = match(suppressed);
  const local = playResolution(w,true,{ ignoreCost:reviewKey(plan,day) });
  if (!same(without,match(local))) throw Error("Local replay drift");
  const review = on.reviews.find(r => r.day === day && r.plan === plan);
  const evidence = review?.credits.map(u => u.day) ?? [];
  const facts = { day, booked:plan.day, role:plan.role, evidence, actual, without,
    firstAttendanceWithout:arrival(suppressed) };
  if (!review) {
    if (!same(actual,without)) throw Error("Change without a cost");
    return { ...facts,finding:"no active cost" };
  }
  // For an individual lesson also replay from its original update. Do
  // not compare different bookings or attribute newly displaced credit.
  const before = on.updates.filter(u => u.day < day);
  const removed = review.credits.flatMap(u => {
    const minus = playResolution(w,true,{ omit:keyOf(u.source) });
    if (!same(prefix(on,day),prefix(minus,day)) || !same(minus.updates.filter(x => x.day < day),
        before.map(x => x === u ? { ...x,delta:0 } : x))) return [];
    return [{ receipt:u.day, decision:match(minus) }];
  });
  const corroborated = removed.some(r => same(r.decision,without));
  return { ...facts, removed, finding:!corroborated ? "no matched single lesson" :
    actual.move !== without.move ? "cost changed choice" :
    actual.move === "protect" ? "protected without cost" : "unchanged other choice" };
}

export function replayReport(w: ResolutionWorld, on: Arm) {
  const actor = w.openings.find(o => o.frame.kind === "home")!.frame.hub;
  const closed = closes(w.study);
  const first = on.updates.find(u => u.target === "cancellation" && u.source.actor === actor && u.delta);
  const minus = first && playResolution(w,true,{ omit:keyOf(first.source) });
  const path = (arm:Arm) => ({ firstAttendance:arrival(arm),
    dates:arm.evenings.map(e => ({ day:e.day,booked:e.slot.booking.plans[0].day,...choice(e,actor) })) });
  const later = w.steps.filter(s => s.actor === actor && closed !== undefined && s.day > closed);
  const home = new Set(w.objectives.filter(([,aim]) => aim === "date").map(([id]) => id));
  return { ...path(on), firstCost:first?.day, withoutFirst:minus ? path(minus) : undefined,
    daysAfter:later.length, homeGoal:later.filter(s => s.goal && home.has(s.goal.concern)).length,
    after:closed === undefined ? { finding:"still open" } : afterResult(w,on,actor,closed) };
}
