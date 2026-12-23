// Post-score explanation only. Inspect priorities on the frozen daily agendas.
// Never create a new appointment, change a choice, or supply a vote.
import { isDeepStrictEqual as same } from "node:util";
import { readFileSync } from "node:fs";
import { movementForGoal } from "../lib/rehearsal/goal-judge";
import { chooseEvening } from "../lib/rehearsal/evening-choice";
import { scanCommitments } from "../lib/rehearsal/evening-scan";
import { scoreCommitments } from "../lib/rehearsal/evening-score";
import { prepareCommitments } from "./evening-registration";
import expected from "../benchmarks/learning-emergence-v9.json";
import control from "../benchmarks/learning-emergence-v9.control.json";
import paired from "../benchmarks/learning-emergence-v9.paired.json";

const weight = (n: number, committed: boolean) =>
  movementForGoal(n,committed,{ progress:0, confidence:0, reason:"comparison" },0).weight;

try {
  const { inputs,pin } = prepareCommitments(readFileSync(0,"utf8"));
  if (!same(pin,expected)) throw Error();
  const scan = scanCommitments(inputs,pin);
  if (!same(scan.summary,control) || !same(scoreCommitments(scan),paired)) throw Error();
  const rows = scan.runs.flatMap(({ w,off },index) => {
    const frame = w.openings.find(o => o.frame.kind === "home")!.frame;
    if (off.bookings.length !== 1 || pin.days !== 60) throw Error();
    const booking = off.bookings[0];
    return booking.plans.map(plan => {
      const actor = w.seed.actors.find(a => a.id === plan.actor)!;
      const concern = actor.concerns.find(c => c.id === plan.concern)!;
      const held = !!w.seed.intentPolicy?.moves.some(m =>
        m.actor === actor.id && m.concern === concern.id && m.tactic === "pause");
      const side = actor.id === frame.other ? "visitor" : "hub";
      const policy = side === "visitor" ? frame.policy.other : frame.policy.hub;
      const row = { calendar:index+1, side, days:0, otherGoal:0, independent:0, stronger:0, conflictingTask:0,
        canProtect:0, original:0, replacement:0 };
      for (const step of w.steps.filter(s => s.actor === actor.id && s.day > plan.day)) {
        row.days++;
        const level = concern.intensity - (step.day - w.seed.day)*concern.fade;
        const goal = step.goal;
        if (goal && goal.concern !== plan.concern) {
          row.otherGoal++;
          if (w.objectives.some(([id,aim]) => id === goal.concern && aim === "independent")) row.independent++;
          if (weight(goal.intensity,!!goal.commitment) > weight(level,true)) row.stronger++;
        }
        const busy = !!(step.cue || step.recalled || step.directorBeats?.length ||
          step.inbox?.length || step.turn?.kind === "respond");
        if (busy) row.conflictingTask++;
        const actual = off.evenings.find(e => e.day === step.day);
        const choice = chooseEvening({ plan, actor, step, level, side:policy, held, busy,
          replacement:!!actual?.slot.change, knownConflictTomorrow:false });
        if (choice.move === "protect") row.canProtect++;
        if (actual) {
          if (!same(choice,actual.choices.find(c => c.actor === actor.id))) throw Error();
          if (actual.slot.change) row.replacement++;
          else row.original++;
        }
      }
      return row;
    });
  });
  console.table(rows);
} catch {
  console.error("Expected the registered opening and verified v9 outputs. No diagnostics.");
  process.exitCode = 2;
}
