// Offline v4. Keep the registered v3 files untouched. The scanner verifies
// identical controls for every cell before accepting any new margin.
import { appointment, experience, keyOf, routesFor, scopeOf, type Appointment, type Attendance,
  type Owner, type Performance, type Receipt, type Update } from "./route-experience";
import { priors, type Move, type Role } from "./route-policy";
import type { World } from "./route-play";
import type { RelationshipFrame } from "./frames";
import type { Step } from "./types";

export function posterior(book: ReturnType<typeof experience>, owner: Owner, day: number) {
  // The existing ledger admits at most one witnessed act per scope and day.
  const { history, evidence } = book.scores(owner, day);
  const verbs = routesFor(owner.kind);
  const updates = book.updates.filter(u => scopeOf(u.source) === scopeOf(owner) &&
    u.day < day && u.day > day - 30);
  const ranks = verbs.map(move => {
    const count = history.filter(a => a.move === move).length;
    const before = (count + 1) / (history.length + verbs.length);
    const delta = updates.filter(u => u.source.move === move).reduce((n, u) => n + u.delta, 0);
    return { move, before, after: Math.round((before + delta) * 1e9) / 1e9 };
  });
  return { history, evidence, ranks };
}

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

type Scores = Record<string, number>;
export type Decision = {
  act: Performance; visible: boolean; eligible: boolean; cold: boolean;
  before: Scores; ranked: Scores; incoming?: Move; order: Move[]; evidence: Receipt[];
  // Snapshot positions in the chronological logs, including same-day acts.
  receipts: number; visits: number; updates: number;
};
export type Arm = {
  choices: Decision[]; acts: Performance[]; receipts: Receipt[]; updates: Update[]; visits: Attendance[];
};
type Replay = { ignoreAt?: string; omit?: string };
type Thread = World["openings"][number] & { last?: Performance; dead?: boolean; date?: Appointment };

export function playDirichlet(w: World, learn: boolean, replay: Replay = {}): Arm {
  const book = experience(learn, replay.omit);
  const choices: Decision[] = [], visits: Attendance[] = [];
  function pick(p: Person, incoming: Move | undefined, distracted: boolean, final: boolean) {
    const { owner, step, side, strained, intensity, committed } = p;
    const { kind, role } = owner, { day } = step;
    const order = priors({ role, kind, incoming, side, strained, distracted, final })
      .sort((a, b) => b.score - a.score).map(x => x.move);
    const { history, evidence, ranks } = posterior(book, owner, day);
    const eligible = !busy(step);
    const before = Object.fromEntries(ranks.map(x => [x.move, x.before]));
    const draft = { ...owner, day, intensity, committed };
    const ranked = learn && eligible && keyOf({ ...draft, move: order[0] }) !== replay.ignoreAt
      ? Object.fromEntries(ranks.map(x => [x.move, x.after])) : before;
    const move = order.reduce((best, m) => ranked[m] > ranked[best] ? m : best);
    const act = { ...draft, move };
    const visible = role !== "initiator" || move !== "pause";
    choices.push({ act, before, ranked, order, incoming, evidence, visible, eligible, cold: !history.length,
      visits: visits.length, receipts: book.receipts.length, updates: book.updates.length });
    if (!visible) return;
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
  return { choices, acts: book.acts, receipts: book.receipts, updates: book.updates, visits };
}
