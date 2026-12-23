import { days } from "./horizon-world";
// Offline v11. Preserve v10 apart from retiring a privately settled check,
// authenticating the filing and the optional post-delivery cost replay.
import { finished, type ResolutionWorld as World } from "./resolution-world";
import { verifyStudy } from "./resolution-lab";
import { memory, type Log } from "./intention-memory";
import { answerTime, reserve, type Booking, type Closing } from "./intention-book";
import { chooseEvening } from "./evening-choice";
import { reconsider, returnOrder } from "./cancellation-choice";
import { exchange, attendance, witnessed, due, replacement, type Slot, type Evening } from "./evening-evidence";
import { afterContact, evaluatePressure, type Contact, type PersonalDeadline, type Reading } from "./initiative-pressure";
import { cancellationBook, type Lesson, type Reaction } from "./cancellation-book";
import { pressure } from "./exploration-sources";
import { keyOf, scopeOf, type Attendance,
  type Owner, type Performance, type Receipt } from "./route-experience";
import { priors, type Move, type Role } from "./route-policy";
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
  const active = !finished(w,actor,c.id,day) && intensity > 0 && !hold && step.stress < a.threshold && !!step.goal;
  const canStart = active && step.goal!.concern === c.id && step.goal!.partners.includes(partner) &&
    step.goal!.tactic !== "pause";
  const owner: Owner = { actor, partner, concern: c.id, role, kind: frame.kind };
  return { owner, a, c, intensity, active, canStart, held:!!hold, committed: !!c.commitment, step,
    side: visitor ? frame.policy.other : frame.policy.hub, strained: step.stress >= a.threshold - 10 };
}
type Person = ReturnType<typeof person>;
function busy(step: Step) {
  return !!(step.cue || step.recalled || step.directorBeats?.length || step.inbox?.length ||
    step.turn?.kind === "respond");
}

type Basis = { cancelled?: number; intentDay?: number; crossed?: number; origin: "opening" | "initiative"; contact: Contact; previous?: Move };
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
export type Review = { plan: Performance; day: number; before: ReturnType<typeof chooseEvening>;
  after: ReturnType<typeof chooseEvening>; credits: Lesson[] };
export type Arm = {
  reactions: Reaction[]; reviews: Review[];
  log: Log[]; replies: Closing[]; bookings: Booking[]; evenings: Evening[];
  decisions: Consideration[]; choices: Decision[]; acts: Performance[]; receipts: Receipt[]; updates: Lesson[]; visits: Attendance[];
};
export const reviewKey = (plan: Performance, day:number) => JSON.stringify([keyOf(plan),day]);
type Replay = { suppressAfter?: { actor:string; day:number }; ignoreCost?: string; ignoreAt?: string; omit?: string; ignoreInhibition?: string };
export const impulseKey = (owner: Owner, day: number) => JSON.stringify([scopeOf(owner),day]);
type Thread = World["openings"][number] & {
  state: Map<string, Impulse>; exchange?: [Performance, Performance];
  dead?: boolean; date?: Slot;
};
function clear(): Impulse {
  return { contact: { relieved: false }, above: false };
}

export function playResolution(w: InitiativeWorld, learn: boolean, replay: Replay = {}): Arm {
  const intentions = memory(14);
  const replies: Closing[] = [], bookings: Booking[] = [], evenings: Evening[] = [];
  const decisions: Consideration[] = [];
  const book = cancellationBook(learn, replay.omit);
  const reviews: Review[] = [];
  function dueElsewhere(p: Person, day: number) {
    return !!w.deadlines?.some(d => d.actor === p.owner.actor && d.concern !== p.owner.concern &&
      d.knownDay <= p.step.day && d.dueDay === day && p.a.concerns.some(c =>
        c.id === d.concern && !finished(w,p.owner.actor,c.id,p.step.day) && c.intensity - (p.step.day - w.seed.day)*c.fade > 0));
  }
  const choices: Decision[] = [], visits: Attendance[] = [];
  function pick(p: Person, incoming: Move | undefined, distracted: boolean, basis: Basis) {
    const { owner, step, side, strained, intensity, committed } = p;
    const { kind, role } = owner, { day } = step;
    const usual = priors({ role, kind, incoming, side, strained, distracted, final: false })
      .sort((a, b) => b.score - a.score).map(x => x.move);
    const returning = book.pending(owner,day);
    const order = returning && role === "initiator"
      ? returnOrder(usual,side,strained,dueElsewhere(p,day)) : usual;
    if (returning) basis = { ...basis, cancelled:returning.cancelled };
    const { history, evidence, ranks } = book.ranks(owner,day);
    // Called only for a real turn in the correct role. A responder still
    // needs an active concern, even if another goal won the day's agenda.
    const free = !busy(step) && !step.mistake;
    const intent = intentions.take(owner, day, free && (role === "initiator" ? p.canStart : p.active));
    const proposal = intent?.move;
    if (intent) basis = { ...basis, intentDay: intent.origin };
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
      book.routes().filter(u => scopeOf(u.source) === scopeOf(p.owner) && u.day < day && u.day > day - 30)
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
    const slot = t.date!;
    const decide = (plan: Performance) => {
      const p = person(w,t.frame,day,plan.actor,plan.role);
      // The partner comes from the accepted invitation. A reserved evening
      // is never a new initiative. Only today's state enters either choice.
      const input = { plan, actor:p.a, side:p.side, level:p.intensity,
        held:p.held, step:p.step, busy:busy(p.step), replacement:!!slot.change,
        knownConflictTomorrow:dueElsewhere(p,day+1) };
      const suppress = replay.suppressAfter;
      const withhold = suppress && suppress.actor === plan.actor && day > suppress.day;
      const credits = withhold || replay.ignoreCost === reviewKey(plan,day) ? [] : book.costs(plan,day);
      const after = reconsider(input,credits.reduce((sum,u) => sum - u.delta,0));
      if (credits.length) reviews.push({ plan, day, before:chooseEvening(input), after, credits });
      return after;
    };
    const [a,b] = slot.booking.plans;
    const evening = exchange(slot,[decide(a),decide(b)]);
    const outcome = witnessed(evening);
    evenings.push(evening);
    visits.push(...attendance(evening));
    book.complete(evening);
    t.date = outcome === "moved" ? replacement(evening) : undefined;
    t.dead = outcome === "together";
    if (t.dead || outcome === "broken") intentions.resolve(t.frame.kind,t.frame.hub,t.frame.other,day);
    if (outcome === "broken") {
      // A delivered cancellation answers the old invitation. Both sides
      // know when contact occurred. Neither side was promised a reply.
      for (const actor of t.state.keys()) reset(t,day,actor,{ lastContact:day, relieved:false });
      return;
    }
    if (!t.dead && !t.date) for (const s of t.state.values()) s.contact = { ...s.contact, relieved:false };
  }

  const threads: Thread[] = w.openings.map(x => ({ ...x,
    state: new Map([ [x.frame.other,clear()], [x.frame.hub,clear()] ]) }))
    .sort((a,b) => Number(a.frame.kind === "home") - Number(b.frame.kind === "home"));
  for (let day = 1; day <= days; day++) {
    intentions.tick(day, owner => {
      const a = w.seed.actors.find(a => a.id === owner.actor);
      const c = a?.concerns.find(c => c.id === owner.concern);
      return !!c && !finished(w,owner.actor,c.id,day) && c.intensity - (day - w.seed.day) * c.fade > 0;
    });
    let distracted = false;
    for (const t of threads) {
      if (t.dead || day < t.day) continue;
      if (t.date && due(t.date) === day) { settle(t,day); continue; }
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
      const start = basis(lead);
      const ask = pick(lead, start.previous, false, start);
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
        intentions.resolve(frame.kind,frame.hub,frame.other,day);
        continue;
      }
      const answer: Performance = pick(reply, ask.move, home && distracted, basis(reply))!;
      // A test named by the visitor does not verify the hub's independent result.
      if (!(frame.kind === "research" && ask.actor === frame.hub && answer.move === "test"))
        book.observe(ask, answer);
      if (log) log.decision = "reached";
      if (day === t.day) { intentions.form(ask); intentions.form(answer); }
      if (!home) distracted = !w.seed.withoutCarry && answer.move === "pause";
      t.exchange = [ask, answer];
      for (const [own,other] of [[ask,answer], [answer,ask]]) {
        const before = t.state.get(own.actor)!.contact;
        reset(t,day,own.actor,afterContact(before,day,own.move,other.move,own === ask));
      }
      const closing = answerTime(ask, answer, {
        available: lead.canStart && !busy(lead.step) && !lead.step.mistake,
        strained: lead.strained || lead.side.outlook === "strained",
        separate: lead.side.behavior === "pursue" && lead.side.knowledge === "knows",
      });
      if (closing) replies.push(closing);
      if (closing?.move === "accept" || (ask.move === "plan" && answer.move === "plan")) {
        t.date = { booking:reserve(ask, answer, closing) };
        bookings.push(t.date.booking);
        t.exchange = undefined;
      }
      t.dead = answer.move === "pursue" || (ask.move === "test" && answer.move === "test");
      if (t.dead) intentions.resolve(frame.kind,frame.hub,frame.other,day);
    }
  }
  verifyStudy(w,book.acts,w.study);
  return { reactions:book.reactions, reviews, choices, decisions, replies, evenings, bookings, log: intentions.log, acts: book.acts, receipts: book.receipts, updates: book.updates, visits };
}
