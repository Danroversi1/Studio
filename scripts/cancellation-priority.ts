// Post-score diagnostic of the frozen v9 control only. No appointments,
// observations or choices from this script feed back into the agenda.
import { readFileSync } from "node:fs";
import { isDeepStrictEqual as same } from "node:util";
import { chooseEvening } from "../lib/rehearsal/evening-choice";
import { scanCommitments, type Scan } from "../lib/rehearsal/evening-scan";
import { movementForGoal } from "../lib/rehearsal/goal-judge";
import { prepareCommitments } from "./evening-registration";
import expected from "../benchmarks/learning-emergence-v9.json";
import control from "../benchmarks/learning-emergence-v9.control.json";

const weight = (level: number, committed: boolean) =>
  movementForGoal(level, committed, { progress: 0, confidence: 0, reason: "comparison" }, 0).weight;

function audit({ w, off }: Scan["runs"][number], index: number) {
  const frame = w.openings.find(o => o.frame.kind === "home")!.frame;
  const hub = w.seed.actors.find(a => a.id === frame.hub)!;
  const aims = new Map(w.objectives);
  const check = hub.concerns.find(c => aims.get(c.id) === "independent")!;
  if (off.bookings.length !== 1) throw Error();
  const plan = off.bookings[0].plans.find(p => p.actor === hub.id)!;
  const home = hub.concerns.find(c => c.id === plan.concern)!;
  if (aims.get(home.id) !== "date") throw Error();
  const held = !!w.seed.intentPolicy?.moves.some(m =>
    m.actor === hub.id && m.concern === home.id && m.tactic === "pause");
  const steps = w.steps.filter(s => s.actor === hub.id);
  const row = { calendar: index + 1, days: steps.length, independentTop: 0, namedPartner: 0,
    fadedDays: 0, levelChanges: 0, checkReports: 0, labReplies: 0, checkReplies: 0,
    afterBooking: 0, checkLeads: 0, canProtect: 0 };
  let previous: number | undefined;
  // Match delivered replies to the original report via witnessedRequests'
  // request key. A reply can also be a refusal or an inconclusive result.
  const checkKeys = new Set<string>();
  for (const [i, step] of steps.entries()) {
    const { day, goal, cue } = step;
    if (day !== w.seed.day + i) throw Error();
    const level = check.intensity - i * check.fade;
    if (level < check.intensity) row.fadedDays++;
    if (goal?.concern === check.id) {
      row.independentTop++;
      if (goal.partners.length) row.namedPartner++;
      if (previous !== undefined && previous !== goal.intensity) row.levelChanges++;
      previous = goal.intensity;
    }
    if (cue?.type === "Report" && cue.concern === check.id) {
      row.checkReports++;
      checkKeys.add(JSON.stringify(["request", hub.id, day, cue.id]));
    }
    for (const reply of step.labReplies ?? []) {
      row.labReplies++;
      if (checkKeys.has(reply.request)) row.checkReplies++;
    }
    if (day <= plan.day) continue;
    row.afterBooking++;
    const homeLevel = home.intensity - i * home.fade;
    if (goal?.concern === check.id && weight(goal.intensity, !!goal.commitment) > weight(homeLevel, true))
      row.checkLeads++;
    // Reuse the due-day rule on each remaining step as in evening-coverage.
    // V9 has no personal deadlines. Verify against every actual due day.
    const actual = off.evenings.find(e => e.day === day);
    const busy = !!(cue || step.recalled || step.directorBeats?.length ||
      step.inbox?.length || step.turn?.kind === "respond");
    const choice = chooseEvening({ plan, actor: hub, step, side: frame.policy.hub, level: homeLevel,
      held, busy, replacement: !!actual?.slot.change, knownConflictTomorrow: false });
    if (actual && !same(choice, actual.choices.find(c => c.actor === hub.id))) throw Error();
    if (choice.move === "protect") row.canProtect++;
  }
  if (steps.length !== expected.days) throw Error();
  return row;
}

try {
  const { inputs, pin } = prepareCommitments(readFileSync(0, "utf8"));
  if (!same(pin, expected) || pin.days !== 60) throw Error();
  const scan = scanCommitments(inputs, pin);
  if (!same(scan.summary, control)) throw Error();
  console.table(scan.runs.map(audit));
} catch {
  console.error("Expected the registered opening and verified v9 control. No diagnostics.");
  process.exitCode = 2;
}
