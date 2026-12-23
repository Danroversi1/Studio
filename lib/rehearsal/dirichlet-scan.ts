import { isDeepStrictEqual as same } from "node:util";
import { fingerprint } from "./emergence-opening";
import { coverage } from "./emergence-scan";
import { supportedGap } from "./goal-benchmark";
import { outcomeControl } from "./outcome-control";
import { world } from "./route-play";
import { playDirichlet, type Arm } from "./dirichlet-play";
import type { Input } from "./route-fixture";
import type { Role } from "./route-policy";

function measure(input: Input) {
  const w = world(input);
  const original = outcomeControl(w);
  const off = playDirichlet(w, false);
  const { acts, receipts, visits } = off;
  const sequence = [acts.map(a => [a.actor, a.partner, a.concern, a.role, a.move]),
    receipts.map(r => [acts.indexOf(r.source), r.outcome]), visits.map(e => [e.actor, e.partner, e.act])];
  const dated = [sequence, acts.map(a => a.day), receipts.map(r => r.day), visits.map(v => v.day)];
  const cues = w.steps.flatMap(s => s.cue ? [[s.day, s.actor, s.cue.id, s.cue.concern]] : []);
  const choices = opportunities(off);
  const shape = (c: typeof original.choices[number]) => [c.role, c.cold, !!c.supported];
  if (off.updates.length || original.dated !== fingerprint(dated) ||
      original.sequence !== fingerprint(sequence) || original.full !== fingerprint([dated, cues]) ||
      !same(choices.map(shape), original.choices.map(shape))) throw Error("Control drift");
  return { w, off, original, choices };
}

function opportunities(off: Arm) {
  return off.choices.filter(c => c.eligible && c.visible).map(c => {
    const gap = (set: Set<string>) => supportedGap(c.before, c.before, c.act.move, set);
    return { role: c.act.role, cold: c.cold, gross: gap(new Set(c.order))!,
      supported: gap(new Set(c.evidence.map(e => e.source.move))) };
  });
}

export function scanDirichlet(inputs: Input[]) {
  const runs = inputs.map(measure);
  const groups = [...new Set(runs.map(r => r.original.dated))];
  const choices = runs.flatMap(r => r.choices);
  const supported = (cs: typeof choices) => cs.flatMap(c => c.supported ?? []);
  const byRole = (role: Role) => {
    const all = choices.filter(c => c.role === role);
    const eligible = supported(all);
    const gaps = eligible.map(x => x.raw).filter(x => x > 1e-8);
    return { gross: coverage(all.map(c => c.gross)), cold: all.filter(c => c.cold).length,
      supported: coverage(eligible), minPositiveSupported: gaps.length ? Math.min(...gaps) : null };
  };
  const rows = runs.map((r,i) => ({ ...inputs[i].delay, group: groups.indexOf(r.original.dated) + 1,
    ...coverage(supported(r.choices)) }));
  const summary = { fixture: "learning-emergence-v4", mode: "control-only", calendars: inputs.length,
    histories: new Set(runs.map(r => r.original.full)).size, datedThreads: groups.length,
    sequences: new Set(runs.map(r => r.original.sequence)).size,
    starts: byRole("initiator"), answers: byRole("responder"), rows,
    eligible: rows.some(r => r.under40 > 0), v3Controls: fingerprint(runs.map(r => r.original)),
    controls: fingerprint(runs.map(r => [r.original.dated, r.choices])) };
  return { runs, summary };
}
export type Scan = ReturnType<typeof scanDirichlet>;
