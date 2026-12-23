import { fingerprint } from "./emergence-opening";
import { coverage } from "./emergence-scan";
import { supportedGap } from "./goal-benchmark";
import { scanDirichlet } from "./dirichlet-scan";
import { playExploration, type Arm } from "./exploration-play";
import { scopeOf } from "./route-experience";
import type { World } from "./route-play";
import type { Input } from "./route-fixture";
import type { Role } from "./route-policy";

function measure(w: World) {
  const off = playExploration(w, false);
  if (off.updates.length) throw Error("Rated control");
  const { acts, receipts, visits } = off;
  const sequence = [acts.map(a => [a.actor, a.partner, a.concern, a.role, a.move]),
    receipts.map(r => [acts.indexOf(r.source), r.outcome]), visits.map(e => [e.actor, e.partner, e.act])];
  const dated = [sequence, acts.map(a => a.day), receipts.map(r => r.day), visits.map(v => v.day)];
  const cues = w.steps.flatMap(s => s.cue ? [[s.day, s.actor, s.cue.id, s.cue.concern]] : []);
  const opportunities = off.choices.filter(c => c.eligible && c.visible).map(c => {
    const gap = (set: Set<string>) => supportedGap(c.before, c.before, c.act.move, set);
    const prior = acts.filter(a => a.day < c.act.day && scopeOf(a) === scopeOf(c.act));
    const later = acts.some(a => a.day > c.act.day && a.kind === "home");
    return { role: c.act.role, kind: c.act.kind, cold: c.cold, gross: gap(new Set(c.order))!,
      supported: gap(new Set(c.evidence.map(e => e.source.move))),
      tried: new Set(prior.map(a => a.move)).size, later };
  });
  const original = { dated: fingerprint(dated), sequence: fingerprint(sequence), full: fingerprint([dated, cues]) };
  return { w, off, original, opportunities };
}

export function sources(arm: Arm) {
  const { choices, receipts, updates } = arm;
  const trials = choices.filter(c => c.trial && c.visible).map(c => c.act);
  const slips = choices.filter(c => c.lapse && c.visible).map(c => c.act);
  return {
    proposals: choices.filter(c => c.proposal).length,
    tried: trials.length, trialOutcomes: receipts.filter(r => trials.includes(r.source)).length,
    chances: choices.filter(c => c.chance > 0).length, lapses: choices.filter(c => c.lapse).length,
    witnessedLapses: slips.length, lapseOutcomes: receipts.filter(r => slips.includes(r.source)).length,
    lapseLessons: updates.filter(u => u.delta && slips.includes(u.source)).length,
  };
}

export function scanExploration(inputs: Input[], expectedControls?: string) {
  // Verify v4 independently. Reuse only the original world and untouched agendas.
  const previous = scanDirichlet(inputs);
  if (expectedControls && previous.summary.controls !== expectedControls) throw Error("v4 control drift");
  const runs = previous.runs.map(r => measure(r.w));
  const groups = [...new Set(runs.map(r => r.original.dated))];
  const choices = runs.flatMap(r => r.opportunities);
  const supported = (cs: typeof choices) => cs.flatMap(c => c.supported ?? []);
  const byRole = (role: Role) => {
    const all = choices.filter(c => c.role === role);
    const eligible = supported(all);
    const gaps = eligible.map(x => x.raw).filter(x => x > 1e-8);
    const tried = all.filter(c => c.tried >= 2 && c.supported);
    const strict = tried.filter(c => coverage([c.supported!]).under40 > 0);
    return { gross: coverage(all.map(c => c.gross)), cold: all.filter(c => c.cold).length,
      supported: coverage(eligible), minPositiveSupported: gaps.length ? Math.min(...gaps) : null,
      twoTactics: tried.length, uniqueWithinCap: strict.length,
      laterHome: strict.filter(c => c.later).length,
      homeWithLaterHome: strict.filter(c => c.later && c.kind === "home").length };
  };
  const rows = runs.map((r,i) => ({ ...inputs[i].delay, group: groups.indexOf(r.original.dated) + 1,
    ...coverage(supported(r.opportunities)), ...sources(r.off) }));
  const summary = { fixture: "learning-emergence-v5", mode: "control-only", calendars: inputs.length,
    histories: new Set(runs.map(r => r.original.full)).size, datedThreads: groups.length,
    sequences: new Set(runs.map(r => r.original.sequence)).size,
    starts: byRole("initiator"), answers: byRole("responder"), rows,
    eligible: rows.some(r => r.under40 > 0), v4Controls: previous.summary.controls,
    controls: fingerprint(runs.map(r => [r.original, r.opportunities, r.off.choices])) };
  return { runs, summary };
}
export type Scan = ReturnType<typeof scanExploration>;
