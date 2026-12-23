// The v3 gate is control only. No judge, provider, or learned branch here.
import { fingerprint } from "./emergence-opening";
import { coverage } from "./emergence-scan";
import { supportedGap } from "./goal-benchmark";
import type { RelationshipFrame } from "./frames";
import { appointment, experience, type Appointment, type Attendance,
  type Owner, type Performance } from "./route-experience";
import { priors, type Move, type Role } from "./route-policy";
import { world, type World } from "./route-play";
import type { Input } from "./route-fixture";
import type { Step } from "./types";

function person(w: World, frame: RelationshipFrame, day: number, role: Role) {
  const lead = role === "initiator";
  const actor = lead ? frame.other : frame.hub, partner = lead ? frame.hub : frame.other;
  const a = w.seed.actors.find(x => x.id === actor)!;
  const step = w.steps.find(x => x.actor === actor && x.day === day)!;
  const aim = frame.kind === "home" ? "date" : lead ? "method" : "independent";
  const objectives = new Map(w.objectives);
  const matches = a.concerns.filter(c => objectives.get(c.id) === aim);
  if (matches.length !== 1 || (lead && matches[0].id !== frame.concern)) throw Error("Ambiguous route");
  const c = matches[0], intensity = c.intensity - (day - w.seed.day) * c.fade;
  const hold = w.seed.intentPolicy?.moves.some(m =>
    m.actor === actor && m.concern === c.id && m.tactic === "pause");
  if (intensity <= 0 || hold || step.stress >= a.threshold || !step.goal ||
      (lead && (step.goal.concern !== c.id || !step.goal.partners.includes(partner) ||
        step.goal.tactic === "pause"))) return;
  const owner: Owner = { actor, partner, concern: c.id, role, kind: frame.kind };
  return { owner, intensity, committed: !!c.commitment, step, side: lead ? frame.policy.other : frame.policy.hub,
    strained: step.stress >= a.threshold - 10 };
}
type Person = NonNullable<ReturnType<typeof person>>;
function busy(step: Step) {
  return !!(step.cue || step.recalled || step.directorBeats?.length || step.inbox?.length ||
    step.turn?.kind === "respond");
}
type Gap = { raw: number; effective: number };
type Thread = World["openings"][number] & { last?: Performance; dead?: boolean; date?: Appointment };

export function outcomeControl(w: World) {
  const book = experience(false);
  const choices: { role: Role; gross: Gap; supported?: Gap; cold: boolean }[] = [];
  const visits: Attendance[] = [];
  function pick(p: Person, incoming: Move | undefined, distracted: boolean, final: boolean) {
    const { owner, step, side, strained, intensity, committed } = p;
    const { kind, role } = owner, { day } = step;
    // Use the old behavior only to break ties. Discard all its weights.
    const order = priors({ role, kind, incoming, side, strained, distracted, final })
      .sort((a, b) => b.score - a.score).map(x => x.move);
    const { history, evidence, ranks } = book.scores(owner, day);
    const scores = Object.fromEntries(ranks.map(x => [x.move, x.before]));
    const move = order.reduce((best, m) => scores[m] > scores[best] ? m : best);
    const act = { ...owner, intensity, committed, day, move };
    if (role === "initiator" && move === "pause") return;
    if (!busy(step)) {
      const supported = supportedGap(scores, scores, move, new Set(evidence.map(e => e.source.move)));
      choices.push({ role, gross: supportedGap(scores, scores, move, new Set(order))!,
        supported, cold: !history.length });
    }
    book.record(act);
    return act;
  }

  const threads: Thread[] = w.openings.map(x => ({ ...x })).sort((a,b) =>
    Number(a.frame.kind === "home") - Number(b.frame.kind === "home"));
  for (let day = 1; day <= 30; day++) {
    let distracted = false;
    for (const t of threads) {
      const offset = day - t.day;
      if (t.date?.due === day) {
        // A separate reserved evening. Both participants must enact attendance.
        // Neither free time nor the passage of a day is a kept appointment.
        const events: Attendance[] = [];
        for (const plan of t.date.plans) {
          const p = person(w, t.frame, day, plan.role);
          if (!p || busy(p.step) || p.step.goal?.concern !== plan.concern) continue;
          const next = p.step.goal.readingMove;
          const own = next?.partner === plan.partner ? next.move : undefined;
          if (own === "pursue" || (p.side.behavior === "pursue" && p.side.knowledge === "knows"))
            events.push({ ...p.owner, day, act: "cancelled" });
          else if (own === "plan" || (!next && !p.strained && p.step.goal.tactic === "plan" &&
              p.step.goal.partners.includes(plan.partner)))
            events.push({ ...p.owner, day, act: "attended" });
        }
        visits.push(...events);
        book.complete(t.date, events);
      }
      if (t.dead || ![0, 1, 3, 7].includes(offset) || (offset && !t.last)) continue;
      const lead = person(w, t.frame, day, "initiator"), reply = person(w, t.frame, day, "responder");
      if (!lead || !reply) continue;
      const home = t.frame.kind === "home";
      const ask = pick(lead, t.last?.move, false, offset === 7);
      if (!ask) {
        if (t.last && t.last.move !== "pause" && !book.receipts.some(r => r.source === t.last))
          book.silence(t.last, day);
        continue;
      }
      if (t.last && !book.receipts.some(r => r.source === t.last)) book.observe(t.last, ask);
      if (ask.move === "pursue") { t.dead = true; continue; }
      const answer: Performance = pick(reply, ask.move, home && distracted, offset === 7)!;
      book.observe(ask, answer);
      if (!home) distracted = !w.seed.withoutCarry && answer.move === "pause";
      t.last = answer;
      if (ask.move === "plan" && answer.move === "plan") t.date = appointment(ask, answer);
      t.dead = !!t.date || answer.move === "pursue" || (ask.move === "test" && answer.move === "test");
    }
  }
  if (book.updates.length) throw Error("Rated control");
  const acts = book.acts.map(a => [a.actor, a.partner, a.concern, a.role, a.move]);
  const receipts = book.receipts.map(r => [book.acts.indexOf(r.source), r.outcome]);
  const sequence = [acts, receipts, visits.map(e => [e.actor, e.partner, e.act])];
  const dated = [sequence, book.acts.map(a => a.day), book.receipts.map(r => r.day), visits.map(v => v.day)];
  const cues = w.steps.flatMap(s => s.cue ? [[s.day, s.actor, s.cue.id, s.cue.concern]] : []);
  return { choices, outcomes: book.receipts.map(r => r.outcome),
    dated: fingerprint(dated), sequence: fingerprint(sequence), full: fingerprint([dated, cues]) };
}

export function scanOutcomes(inputs: Input[]) {
  const runs = inputs.map(x => outcomeControl(world(x)));
  const groups = [...new Set(runs.map(r => r.dated))];
  const choices = runs.flatMap(r => r.choices);
  const supported = (cs: typeof choices) => cs.flatMap(c => c.supported ?? []);
  const byRole = (role: Role) => {
    const all = choices.filter(c => c.role === role);
    const eligible = supported(all);
    const gaps = eligible.map(x => x.raw).filter(x => x > 1e-8);
    return { gross: coverage(all.map(c => c.gross)), cold: all.filter(c => c.cold).length,
      supported: coverage(eligible), minPositiveSupported: gaps.length ? Math.min(...gaps) : null };
  };
  const rows = runs.map((r,i) => ({ ...inputs[i].delay, group: groups.indexOf(r.dated) + 1,
    ...coverage(supported(r.choices)) }));
  const outcomes = runs.flatMap(r => r.outcomes);
  return { fixture: "learning-emergence-v3", mode: "control-only", calendars: inputs.length,
    histories: new Set(runs.map(r => r.full)).size, datedThreads: groups.length,
    sequences: new Set(runs.map(r => r.sequence)).size, starts: byRole("initiator"), answers: byRole("responder"),
    receipts: Object.fromEntries([...new Set(outcomes)].sort().map(o => [o, outcomes.filter(x => x === o).length])),
    rows, eligible: rows.some(r => r.under40 > 0), controls: fingerprint(runs) };
}
