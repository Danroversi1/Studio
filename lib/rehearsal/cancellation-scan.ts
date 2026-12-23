import { fingerprint } from "./emergence-opening";
import { coverage } from "./emergence-scan";
import { supportedGap } from "./goal-benchmark";
import { scanCommitments } from "./evening-scan";
import { counts } from "./cancellation-log";
import { sources } from "./exploration-scan";
import { days } from "./horizon-world";
import { playCancellations } from "./cancellation-play";
import { scopeOf } from "./route-experience";
import type { World } from "./route-play";
import type { Input } from "./route-fixture";
import type { Role } from "./route-policy";

function measure(w: World) {
  const off = playCancellations(w, false);
  if (off.updates.length) throw Error("Rated control");
  const { acts, receipts, visits } = off;
  const sequence = [acts.map(a => [a.actor, a.partner, a.concern, a.role, a.move]),
    receipts.map(r => [acts.indexOf(r.source), r.outcome]), visits.map(e => [e.actor, e.partner, e.act]),
    off.replies.map(c => [acts.indexOf(c.request), acts.indexOf(c.proposal), c.move])];
  // Group by visible action and delivery. Keep private choices out of votes.
  const notices = off.evenings.flatMap(e => e.notices);
  const reactions = off.reactions.map(r => [acts.indexOf(r.source),
    r.response ? acts.indexOf(r.response.reply) : null, r.response?.outcome ?? null]);
  const visible = [sequence,reactions,notices.map(n => [n.from,n.to,n.act,"reason" in n ? n.reason : null])];
  const dated = [visible, acts.map(a => a.day), receipts.map(r => r.day), visits.map(v => v.day), notices];
  const cues = w.steps.flatMap(s => s.cue ? [[s.day, s.actor, s.cue.id, s.cue.concern]] : []);
  const opportunities = off.choices.filter(c => c.eligible && c.visible).map(c => {
    const gap = (set: Set<string>) => supportedGap(c.before, c.before, c.act.move, set);
    const prior = acts.filter(a => a.day < c.act.day && scopeOf(a) === scopeOf(c.act));
    const later = acts.some(a => a.day > c.act.day && a.kind === "home");
    return { role: c.act.role, kind: c.act.kind, cold: c.cold, gross: gap(new Set(c.order))!,
      supported: gap(new Set(c.evidence.map(e => e.source.move))),
      tried: new Set(prior.map(a => a.move)).size, later };
  });
  const original = { dated: fingerprint(dated), sequence: fingerprint(visible), full: fingerprint([dated, cues]) };
  return { w, off, original, opportunities };
}

export function scanCancellations(inputs: Input[], expected?: {
  v4Controls: string; v5Controls: string; v6Controls: string; v7Controls: string; v8Controls: string; v9Controls: string; agendas: string
}) {
  const previous = scanCommitments(inputs, expected);
  if (expected && (previous.summary.controls !== expected.v9Controls ||
      previous.summary.agendas !== expected.agendas)) throw Error("v9 control drift");
  const runs = previous.runs.map(({ w, agenda }) => ({ ...measure(w), agenda }));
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
    ...coverage(supported(r.opportunities)), ...sources(r.off), activity: counts(r.off) }));
  const summary = { fixture: "learning-emergence-v10", mode: "control-only", calendars: inputs.length,
    histories: new Set(runs.map(r => r.original.full)).size, datedThreads: groups.length,
    sequences: new Set(runs.map(r => r.original.sequence)).size,
    starts: byRole("initiator"), answers: byRole("responder"), rows,
    eligible: rows.some(r => r.under40 > 0), v9Controls: previous.summary.controls,
    days,
    agendas: fingerprint(runs.map(r => [r.w.steps, r.w.openings, r.agenda])),
    controls: fingerprint(runs.map(r => [r.original, r.opportunities, r.off])) };
  return { runs, summary };
}
export type Scan = ReturnType<typeof scanCancellations>;
