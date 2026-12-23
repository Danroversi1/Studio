import { fingerprint } from "./emergence-opening";
import { coverage } from "./emergence-scan";
import { supportedGap } from "./goal-benchmark";
import { fixture, type Input } from "./route-fixture";
import { playRoutes, world, type Arm, type Choice, type World } from "./route-play";
import type { Role } from "./route-policy";

function gaps(choices: Choice[], role: Role, supported: boolean) {
  return choices.flatMap(c => {
    if (c.act.role !== role || !c.visible || !c.eligible) return [];
    const values = Object.fromEntries(c.before.map(x => [x.move, x.score]));
    const allowed = new Set(supported ? c.evidence.map(e => e.source.move) : Object.keys(values));
    const gap = supportedGap(values, values, c.act.move, allowed);
    return gap ? [gap] : [];
  });
}

// Never use a cell label, a scheduled slot, a preference, an internal ID
// encoding a day, or an undelivered item to distinguish two histories.
export function histories(w: World, off: Arm) {
  const events = off.acts.map(a => [a.actor, a.partner, a.concern, a.role, a.move]);
  const receipts = off.receipts.map(r => [off.acts.indexOf(r.source), r.signal]);
  const dated = [events, receipts, off.acts.map(a => a.day), off.receipts.map(r => r.day)];
  const cues = w.steps.flatMap(s => s.cue ? [[s.day, s.actor, s.cue.id, s.cue.concern]] : []);
  return { full: fingerprint([dated, cues]), dated: fingerprint(dated), sequence: fingerprint([events, receipts]) };
}

export function control(w: World) {
  const off = playRoutes(w, false);
  if (off.credits.length) throw Error("Rated control");
  return { w, off, keys: histories(w, off) };
}

export function scanRoutes(inputs: Input[]) {
  const runs = inputs.map(x => control(world(x)));
  const distinct = (key: keyof ReturnType<typeof histories>) => [...new Set(runs.map(r => r.keys[key]))];
  const groups = distinct("dated");
  const report = (choices: Choice[]) => ({
    allStarts: coverage(gaps(choices, "initiator", false)),
    allAnswers: coverage(gaps(choices, "responder", false)),
    starts: coverage(gaps(choices, "initiator", true)),
    answers: coverage(gaps(choices, "responder", true)),
  });
  const rows = runs.map(({ off, keys }, i) => {
    const { starts, answers } = report(off.choices);
    return { ...inputs[i].delay, group: groups.indexOf(keys.dated) + 1,
      starts: starts.total, answers: answers.total,
      under25: starts.under25 + answers.under25, under40: starts.under40 + answers.under40,
      under60: starts.under60 + answers.under60 };
  });
  const summary = { fixture, mode: "control-only", calendars: runs.length,
    histories: distinct("full").length, datedThreads: groups.length, sequences: distinct("sequence").length,
    totalsAcrossCalendars: report(runs.flatMap(r => r.off.choices)), rows,
    eligible: rows.some(r => r.under40 > 0),
    controls: fingerprint(runs.map(r => [r.keys, r.off])) };
  return { runs, summary };
}
export type Scan = ReturnType<typeof scanRoutes>;
