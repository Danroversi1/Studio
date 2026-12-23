import { days } from "./horizon-world";
// V7 changes how the next encounter starts. Keep the frozen v6 action,
// observation, learning and booking rules separate from the impulse to call.
import { afterContact, evaluatePressure, type Contact, type PersonalDeadline, type Reading } from "./initiative-pressure";
import { posterior } from "./dirichlet-play";
import { pressure, recorded } from "./exploration-sources";
import { appointment, experience, keyOf, scopeOf, type Appointment, type Attendance,
  type Owner, type Performance, type Receipt, type Update } from "./route-experience";
import { priors, type Move, type Role } from "./route-policy";
import type { World } from "./route-play";
import type { RelationshipFrame } from "./frames";
import type { Step } from "./types";

export type InitiativeWorld = World & { deadlines?: readonly PersonalDeadline[] };
function person(w: World, frame: RelationshipFrame, day: number, actor: string, role: Role) {
  // An actor retains their own objective and standing when the roles reverse.
  const visitor = actor === frame.other;
  const partner = visitor ? frame.hub : frame.other;
  const a = w.seed.actors.find(x => x.id === actor)!;
  const step = w.steps.find(x => x.actor === actor && x.day === day)!;
  const aim = frame.kind === "home" ? "date" : visitor ? "method" : "independent";
  const objectives = new Map(w.objectives);
  const matches = a.concerns.filter(c => objectives.get(c.id) === aim);
  if (matches.length !== 1 || (visitor && matches[0].id !== frame.concern)) throw Error("Ambiguous route");
  const c = matches[0], intensity = c.intensity - (day - w.seed.day) * c.fade;
  const hold = w.seed.intentPolicy?.moves.some(m =>
    m.actor === actor && m.concern === c.id && m.tactic === "pause");
  const active = intensity > 0 && !hold && step.stress < a.threshold && !!step.goal;
  const canStart = active && step.goal!.concern === c.id && step.goal!.partners.includes(partner) &&
    step.goal!.tactic !== "pause";
  const owner: Owner = { actor, partner, concern: c.id, role, kind: frame.kind };
  return { owner, a, c, intensity, active, canStart, committed: !!c.commitment, step,
    side: visitor ? frame.policy.other : frame.policy.hub, strained: step.stress >= a.threshold - 10 };
}
type Person = ReturnType<typeof person>;
function busy(step: Step) {
  return !!(step.cue || step.recalled || step.directorBeats?.length || step.inbox?.length ||
    step.turn?.kind === "respond");
}

type Basis = { crossed?: number; origin: "opening" | "initiative"; contact: Contact; previous?: Move };
type Impulse = { contact: Contact; above: boolean; pending?: number };
export type Consideration = {
  owner: Owner; day: number; reading: Reading; contact: Contact; crossed?: number;
  decision: "inactive" | "blocked" | "waiting" | "avoided" | "yielded" | "pause" | "reached" | "separate";
};
type Scores = Record<string, number>;
export type Decision = {
  basis: Basis; act: Performance; visible: boolean; eligible: boolean; cold: boolean;
  proposal?: Move; lapse?: Move; chance: number; trial: boolean;
  before: Scores; ranked: Scores; incoming?: Move; order: Move[]; evidence: Receipt[];
  // Snapshot positions in the chronological logs, including same-day acts.
  receipts: number; visits: number; updates: number;
};
export type Arm = {
  decisions: Consideration[]; choices: Decision[]; acts: Performance[]; receipts: Receipt[]; updates: Update[]; visits: Attendance[];
};
type Replay = { ignoreAt?: string; omit?: string; ignoreInhibition?: string };
export const impulseKey = (owner: Owner, day: number) => JSON.stringify([scopeOf(owner),day]);
type Thread = World["openings"][number] & {
  state: Map<string, Impulse>; exchange?: [Performance, Performance];
  openingPlayed?: boolean; dead?: boolean; date?: Appointment;
};
function clear(): Impulse {
  return { contact: { relieved: false }, above: false };
}

export function playInitiative(w: InitiativeWorld, learn: boolean, replay: Replay = {}): Arm {
  const decisions: Consideration[] = [];
  const book = experience(learn, replay.omit);
  const choices: Decision[] = [], visits: Attendance[] = [];
  function pick(p: Person, incoming: Move | undefined, distracted: boolean, offset: number, basis: Basis) {
    const { owner, step, side, strained, intensity, committed } = p;
    const { kind, role } = owner, { day } = step;
    const order = priors({ role, kind, incoming, side, strained, distracted, final: false })
      .sort((a, b) => b.score - a.score).map(x => x.move);
    const { history, evidence, ranks } = posterior(book, owner, day);
    // Only the next day's slot after an actual exchange can use a reading.
    // Proposals expire on blocked days. A new move can be tried once without
    // the learned preference pre-empting it. A repeat is a normal v4 choice.
    const free = !busy(step) && !step.mistake;
    const proposal = free ? recorded(owner, offset) : undefined;
    const trial = !!proposal && !history.some(h => h.move === proposal);
    const before = Object.fromEntries(ranks.map(x => [x.move, x.before]));
    const draft = { ...owner, day, intensity, committed };
    const ranked = learn && free && !trial && keyOf({ ...draft, move: order[0] }) !== replay.ignoreAt
      ? Object.fromEntries(ranks.map(x => [x.move, x.after])) : before;
    const preferred = order.reduce((best, m) => ranked[m] > ranked[best] ? m : best);
    const { lapse, chance } = pressure(w, step, owner, order, ranked, trial || !free);
    const move = trial ? proposal! : lapse ?? preferred;
    const eligible = free && !trial && !lapse;
    const act = { ...draft, move };
    const visible = role !== "initiator" || move !== "pause";
    choices.push({ act, basis, proposal, lapse, chance, trial, before, ranked, order, incoming, evidence, visible, eligible, cold: !history.length,
      visits: visits.length, receipts: book.receipts.length, updates: book.updates.length });
    if (!visible) return;
    book.record(act);
    return act;
  }

  function read(p: Person, contact: Contact) {
    const { day } = p.step;
    // Only this caller's earlier, observed attempts in this exact role.
    const learned = replay.ignoreInhibition === impulseKey(p.owner,day) ? 0 :
      book.updates.filter(u => scopeOf(u.source) === scopeOf(p.owner) && u.day < day && u.day > day - 30)
        .reduce((n,u) => n + u.delta, 0);
    return evaluatePressure({ day, actor: p.a, step: p.step, side: p.side, concern: p.c,
      ...contact, learned, deadlines: w.deadlines });
  }

  function consider(t: Thread, actor: string, day: number) {
    const lead = person(w,t.frame,day,actor,"initiator");
    const reply = person(w,t.frame,day,lead.owner.partner,"responder");
    const state = t.state.get(actor)!;
    const r = read(lead, state.contact);
    const above = r.net >= r.threshold;
    if (!above || !lead.canStart) state.pending = undefined;
    else if (!state.above) state.pending = day;
    state.above = above && lead.canStart;
    const blocked = !reply.active || busy(lead.step) || busy(reply.step) ||
      lead.step.mistake || reply.step.mistake;
    const log: Consideration = { owner: lead.owner, day, reading: r, contact: state.contact,
      crossed: state.pending, decision: !lead.canStart ? "inactive" : blocked ? "blocked" :
        r.avoided ? "avoided" : state.pending === undefined ? "waiting" : "yielded" };
    decisions.push(log);
    if (log.decision === "yielded") return { lead, reply, log };
  }

  function reset(t: Thread, day: number, actor: string, contact: Contact) {
    const p = person(w,t.frame,day,actor,"initiator");
    const r = read(p, contact);
    // A continuously high value is not a new crossing every day.
    t.state.set(actor, { contact, above: p.canStart && r.net >= r.threshold });
  }

  function settle(t: Thread, day: number) {
    const booking = t.date!;
    t.date = undefined;
    const events: Attendance[] = [];
    for (const plan of booking.plans) {
      const p = person(w,t.frame,day,plan.actor,plan.role);
      if (!p.active || (plan.role === "initiator" && !p.canStart) || busy(p.step) ||
          p.step.goal?.concern !== plan.concern) continue;
      const next = p.step.goal.readingMove;
      const own = next?.partner === plan.partner ? next.move : undefined;
      if (own === "pursue" || (p.side.behavior === "pursue" && p.side.knowledge === "knows"))
        events.push({ ...p.owner, day, act: "cancelled" });
      else if (own === "plan" || (!next && !p.strained && p.step.goal.tactic === "plan" &&
          p.step.goal.partners.includes(plan.partner)))
        events.push({ ...p.owner, day, act: "attended" });
    }
    visits.push(...events);
    book.complete(booking, events);
    t.dead = events.some(e => e.act === "cancelled") || events.length === 2;
    if (!t.dead) for (const s of t.state.values()) s.contact = { ...s.contact, relieved: false };
  }

  const threads: Thread[] = w.openings.map(x => ({ ...x,
    state: new Map([ [x.frame.other,clear()], [x.frame.hub,clear()] ]) }))
    .sort((a,b) => Number(a.frame.kind === "home") - Number(b.frame.kind === "home"));
  for (let day = 1; day <= days; day++) {
    let distracted = false;
    for (const t of threads) {
      if (t.dead || day < t.day) continue;
      if (t.date?.due === day) { settle(t,day); continue; }
      const { frame } = t;
      let lead: Person, reply: Person, log: Consideration | undefined;
      if (day === t.day) {
        lead = person(w,frame,day,frame.other,"initiator");
        reply = person(w,frame,day,frame.hub,"responder");
        if (!lead.canStart || !reply.active) continue;
      } else {
        // Only one conversation per pair today. The original visitor wins
        // an exact tie after comparing the excess and oldest pending crossing.
        const candidates = [frame.other,frame.hub].flatMap(actor => consider(t,actor,day) ?? []);
        const excess = (c: Consideration) => c.reading.net - c.reading.threshold;
        candidates.sort((a,b) => excess(b.log) - excess(a.log) || a.log.crossed! - b.log.crossed!);
        if (!candidates.length) continue;
        ({ lead, reply, log } = candidates[0]);
        t.state.get(lead.owner.actor)!.pending = undefined;
      }
      const basis = (p: Person): Basis => ({ crossed: log?.crossed, origin: log ? "initiative" : "opening",
        contact: t.state.get(p.owner.actor)!.contact,
        previous: t.exchange?.find(x => x.actor === p.owner.partner)?.move });
      const home = frame.kind === "home";
      // Never transfer a recorded proposal to a later day or the wrong speaker.
      const slot = t.openingPlayed && day === t.day + 1 && lead.owner.actor === frame.other ? 1 : -1;
      const start = basis(lead);
      const ask = pick(lead, start.previous, false, slot, start);
      if (!ask) {
        if (log) log.decision = "pause";
        continue; // No expected return slot, no witnessed silence.
      }
      const last = t.exchange?.[1];
      if (last && last.actor === reply.owner.actor && last.day > day - 30 &&
          !book.receipts.some(r => r.source === last)) book.observe(last, ask);
      if (ask.move === "pursue") {
        if (log) log.decision = "separate";
        t.dead = true;
        continue;
      }
      const answer: Performance = pick(reply, ask.move, home && distracted, slot, basis(reply))!;
      // A test named by the visitor does not verify the hub's independent result.
      if (!(frame.kind === "research" && ask.actor === frame.hub && answer.move === "test"))
        book.observe(ask, answer);
      if (log) log.decision = "reached";
      if (day === t.day) t.openingPlayed = true;
      if (!home) distracted = !w.seed.withoutCarry && answer.move === "pause";
      t.exchange = [ask, answer];
      for (const [own,other] of [[ask,answer], [answer,ask]]) {
        const before = t.state.get(own.actor)!.contact;
        reset(t,day,own.actor,afterContact(before,day,own.move,other.move,own === ask));
      }
      if (ask.move === "plan" && answer.move === "plan") {
        t.date = appointment(ask,answer);
        t.exchange = undefined;
      }
      t.dead = answer.move === "pursue" || (ask.move === "test" && answer.move === "test");
    }
  }
  return { choices, decisions, acts: book.acts, receipts: book.receipts, updates: book.updates, visits };
}
