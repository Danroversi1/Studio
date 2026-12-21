// Offline documentary exercise. The news tape determines the decision
// dates. A marked price, expiring link or uncorroborated tip is never proof.
import { createHash } from "node:crypto";
import { replayWatch, type Tape, type World } from "./concern-watch";
import { checkCost } from "./cost-trial";
import { practice, recordDraw, sampleSize, type Practice } from "./report-practice";
import { bind, intake, type Lesson, type ScopedAct } from "./situation-memory";
import { desk, observe, records, shift, type Booking, type Intervention } from "./workload";

export function schedule(w: World, tape: Tape, o: Practice, enabled: boolean) {
  const opportunities = (a: Practice["requester"]) =>
    replayWatch(w, a.actor, tape, enabled).attention.filter(
      (t) => t.concern === a.concern && t.verdict === "lead" && t.day <= a.through,
    );
  const sender = opportunities(o.requester),
    reader = opportunities(o.partner);
  // Both must independently have this public version before the action.
  // Matching a private question or reading does not transmit it.
  const out: { day: number; source: string }[] = [];
  for (const a of sender) {
    const b = reader.find((t) => t.source === a.source);
    if (!b || Math.abs(a.day - b.day) > 1) continue;
    const day = Math.max(a.day, b.day);
    if (
      day < o.start ||
      day + 4 > Math.min(o.end, w.raw.day + 29) ||
      day > o.requester.through ||
      day + 1 > o.partner.through
    )
      continue;
    const active = (p: Practice["requester"], d: number) => {
      const c = w.raw.actors.find((x) => x.id === p.actor)?.concerns.find((x) => x.id === p.concern);
      return !!c && c.intensity > (d - w.raw.day) * c.fade;
    };
    if (active(o.requester, day) && active(o.partner, day + 1)) out.push({ day, source: a.source });
  }
  return out.sort((a, b) => a.day - b.day || a.source.localeCompare(b.source));
}
type Slot = ReturnType<typeof schedule>[number];

// A calendar is frozen independently of whether either actor ever notices
// this version. Preserve the previous decision and receipt functions.
function slot(
  o: Practice,
  index: number,
  entry: Slot,
  lessons: Lesson[],
  learn: boolean,
  control?: Intervention,
) {
  const { day, source } = entry;
  const key = (v: string) => JSON.stringify(["watched-issue-v1", source, v]);
  const acts = intake(
    {
      ...o,
      end: day + 1,
      report: key(o.report),
      requester: { ...o.requester, concern: key(o.requester.concern) },
      partner: { ...o.partner, concern: key(o.partner.concern) },
    },
    index,
    lessons,
  );
  const calendar = Math.floor(index / 64);
  const bits = createHash("sha256")
    .update(JSON.stringify(["watch-booking-v1", o.report, calendar, source, day]))
    .digest()[0];
  const job: Booking = { lane: bits & 1 ? "check" : "citation", due: day + 2 + ((bits >> 1) & 1) };
  const { route, later, completed } = desk(acts, job);
  const usable = recordDraw(key(o.report), calendar, day, route, later) < 0.5;
  const copies = records(acts, job, usable, control);
  const changes = acts.flatMap((a) => {
    if (!learn || (control?.role === a.role && control.remove === "credit")) return [];
    const change = observe(a, copies[a.role]);
    return change ? [change] : [];
  });
  return { acts, result: { job, completed, copies, lessons: changes } };
}
function run(o: Practice, index: number, slots: Slot[], learn: boolean, control?: Intervention) {
  if (!slots.length) return;
  const opening = { ...o, end: slots[0].day - 1 };
  const history = bind(opening, practice(opening, index, "neutral", { off: !learn }), { off: !learn });
  const { acts: first, result } = slot(o, index, slots[0], history.lessons, learn, control);
  // The actor can start a new file only once the first has closed. Do
  // not move an intervening report to a better day or skip exploration.
  const follow = slots.find((s) => s.day > slots[0].day + 4 && s.source !== slots[0].source);
  if (!follow) return { first, result };
  const { acts: next, result: last } = slot(o, index, follow, [...history.lessons, ...result.lessons], learn);
  return { first, result, next, last };
}
const publicChoice = (a: ScopedAct) => ({
  role: a.role,
  day: a.day,
  action: a.action,
  explore: a.explore,
  draw: a.draw,
});
export function watchExercise(o: Practice, index: number, slots: Slot[]) {
  if (!Number.isSafeInteger(index) || index < 0 || index >= sampleSize) throw Error("Bad rehearsal cell");
  const path = run(o, index, slots, true);
  if (!path) return;
  const noLearning = run(o, index, slots, false)!;
  const describe = (p: typeof noLearning) => ({
    first: p.first.map(publicChoice),
    next: p.next?.map(publicChoice),
  });
  const base = { on: describe(path), off: describe(noLearning), copies: path.result.copies };
  if (!path.next || !path.last) return { ...base, checks: [], returned: false };
  const complete = { ...path, next: path.next, last: path.last };
  const checks = path.first.flatMap((a) => {
    const score = checkCost(complete, a.role, (c) => {
      const control = run(o, index, slots, true, c);
      if (!control?.next || !control.last) throw Error("Lost opportunity");
      return { ...control, next: control.next, last: control.last };
    });
    return score ? [score] : [];
  });
  const reset = slot(o, index, slots[0], [], false).acts;
  const changed = shift(index, path.first, reset);
  const returned =
    typeof changed === "object" &&
    checks.some((c) => c.role === changed.role && c.reason === "isolated") &&
    path.next.some((a) => a.role === changed.role && a.action === changed.from);
  return { ...base, checks, changed, returned };
}
