// Local to one chronological rehearsal replay. No storage, provider, clock,
// dialogue parsing or knowledge of the other person's private interpretation.
import { appointment, experience, scopeOf, type Appointment, type Attendance,
  type Owner, type Performance, type Update } from "./route-experience";
import type { PairPerspective } from "./frames";
import { routeEvenings } from "./route-evenings";
import type { Move } from "./route-policy";
import type { RouteNote } from "./route-watch";
import type { Run, Step } from "./types";
import type { DailySeed as Seed } from "./daily-seed";

function note(step: Step, entry: RouteNote) {
  (step.routeNotes ??= []).push(entry);
}
function explain(step: Step, update?: Update) {
  if (!update) return;
  const { source, day, outcome, delta } = update;
  note(step, { type: "outcome", partner: source.partner, day, fromDay: source.day,
    move: source.move, outcome, delta });
}

export function routeDecisions(seed: Seed) {
  const evenings = seed.routeLearning === true && seed.routeVersion === 2
    ? routeEvenings(seed, note, explain) : undefined;
  // Both versions share the same action and observation rules. Each replay
  // uses a single ledger for both relationships, including any later awards.
  const legacy = evenings ? undefined : experience(true);
  const book = evenings?.book ?? legacy!;
  const adopted = new Map<string, Performance>();
  const waiting = new Map<string, Performance>();
  // A visible answer is still evidence for the visitor if the responder's
  // own aim is ambiguous. Keep that observation outside every real concern.
  const witnessOnly = new WeakSet<Performance>();
  let booked: Appointment | undefined;

  function choose(step: Step, owner: Owner, proposed: Move): Move {
    const { goal, day } = step;
    if (!goal || owner.actor !== step.actor || goal.concern !== owner.concern) return proposed;
    // The frame identifies the visitor's concern. A responder with several
    // active concerns needs an explicit partner on the winning one. Never
    // infer the hub's stake from the visitor's goal or from a frame label.
    if (owner.role === "responder") {
      const a = seed.actors.find(x => x.id === owner.actor);
      const active = a?.concerns.filter(c => c.intensity - c.fade * (day - seed.day) > 0);
      if (!active?.some(c => c.id === owner.concern) ||
          ((active.length > 1 || goal.partners.length) && !goal.partners.includes(owner.partner))) {
        const reply = { ...owner, day, move: proposed, intensity: 0, committed: false };
        witnessOnly.add(reply);
        adopted.set(owner.actor, reply);
        return proposed;
      }
    }
    const { ranks, history } = book.scores(owner, day);
    const baseline = ranks.find(r => r.move === proposed);
    if (!baseline) return proposed;
    // A fresh reading may try an untried route. Never replace a hold, a
    // separate commitment or the choice to keep an existing appointment.
    const open = (m: Move) => m !== "pause" && m !== "pursue";
    const tried = new Set(history.map(h => h.move));
    const alternatives = ranks.filter(r => open(r.move) && tried.has(r.move))
      .sort((a,b) => b.after - a.after);
    const first = alternatives[0];
    let move = proposed;
    const reserved = owner.kind === "home" && (booked?.due === day || evenings?.dueToday(day));
    if (open(proposed) && tried.has(proposed) && !reserved &&
        first && first.move !== proposed && first.after > (alternatives[1]?.after ?? 0) + 1e-8 &&
        alternatives.every(r => r.before <= baseline.before + 1e-8)) {
      // Habit alone cannot override a validated proposal. With the learned
      // deltas withheld, the proposal must still win (ties favor it).
      move = first.move;
      note(step, { type: "choice", day, partner: owner.partner, proposed, chosen: move });
    }
    adopted.set(owner.actor, { ...owner, day, move, intensity: goal.intensity, committed: !!goal.commitment });
    return move;
  }

  function matching(step: Step, p: Performance, partner: string) {
    const reading = step.goal?.readingMove;
    return p.day === step.day && p.partner === partner && p.concern === step.goal?.concern &&
      reading?.partner === partner && reading.day === step.day - 1 && reading.move === p.move;
  }

  // This callback runs only after the pair engine actually staged the act.
  // A fallback line has no validated verb and never gets reverse-engineered.
  function witnessed(pair: PairPerspective, steps: Map<string, Step>) {
    const [visitor, host] = pair.sides;
    const played = (index: 0 | 1) => {
      const side = pair.sides[index], step = steps.get(side.actor), act = adopted.get(side.actor);
      if (!step || !act || !matching(step, act, side.partner) || act.kind !== pair.kind ||
          act.role !== (index ? "responder" : "initiator") || (!index && act.move === "pause")) return;
      if (witnessOnly.has(act)) {
        // Database concern IDs are UUIDs. This reserved evidence-only key
        // cannot enter a real prior, consume a budget or own a booking.
        const reply = { ...act, concern: "unattributed-reply" };
        witnessOnly.add(reply);
        book.record(reply);
        return reply;
      }
      book.record(act);
      return act;
    };
    const lead = played(0), answer = played(1);
    const key = JSON.stringify([pair.kind, visitor.actor, host.actor]);
    const previous = waiting.get(key);
    // An intervening uncoded scene consumes the pending conversation. A
    // subsequent appearance cannot silently become a reply to the older one.
    waiting.delete(key);
    if (lead && previous && previous.day < lead.day && previous.day > lead.day - 30 &&
        previous.concern === steps.get(host.actor)?.goal?.concern)
      explain(steps.get(host.actor)!, book.observe(previous, lead));
    if (lead && answer) {
      explain(steps.get(visitor.actor)!, book.observe(lead, answer));
      if (witnessOnly.has(answer)) return;
      if (evenings && pair.kind === "home") {
        if (evenings.agree(lead, answer, steps)) return;
      } else if (lead.move === "plan" && answer.move === "plan") {
        booked = appointment(lead, answer);
        for (const plan of booked.plans)
          note(steps.get(plan.actor)!, { type: "booking", day: plan.day, partner: plan.partner, due: booked.due });
        return;
      }
    }
    if (answer && !witnessOnly.has(answer) && answer.move !== "pursue" && lead?.move !== "pursue") waiting.set(key, answer);
  }

  // Original policy, pinned to existing histories.
  // A mutually chosen plan reserves a distinct next-day slot. Enact it only
  // when both sides actively keep that commitment on the due day. A missing
  // reading, an overriding cue or ordinary passage of time proves nothing.
  function attend(path: Run, steps: Step[]) {
    if (evenings) return evenings.attend(path, steps);
    const date = booked;
    if (!date || !steps.length || date.due > steps[0].day) return;
    booked = undefined;
    if (date.due !== steps[0].day) return;
    const day = date.due;
    // Never turn an unrelated meeting or a second planning discussion into
    // the reserved evening. This slot has its own performed actions and scene.
    const pair = date.plans.map(p => p.actor);
    if (path.scenes.some(s => s.day === day && (pair.includes(s.left) || pair.includes(s.right)))) return;
    const events: Attendance[] = [];
    for (const plan of date.plans) {
      const act = adopted.get(plan.actor), s = steps.find(x => x.actor === plan.actor);
      const person = seed.actors.find(a => a.id === plan.actor)!;
      if (!s || !act || witnessOnly.has(act) || scopeOf(act) !== scopeOf(plan) || !matching(s, act, plan.partner) ||
          s.cue || s.inbox?.length || s.directorBeats?.length || s.dispatch || s.answer || s.nextMove ||
          s.labReplies?.length || s.feedback?.length || s.notices?.length || s.crossing ||
          s.stress >= person.threshold - 10) return;
      if (act.move === "plan" || act.move === "pursue")
        events.push({ day: date.due, actor: plan.actor, partner: plan.partner, concern: plan.concern,
          act: act.move === "plan" ? "attended" : "cancelled" });
    }
    if (events.length !== 2) return;
    const [left, right] = pair;
    const kept = events.every(e => e.act === "attended");
    const who = (id: string) => seed.actors.find(a => a.id === id)!.name;
    const actions = kept ? events : events.filter(e => e.act === "cancelled");
    // The existing goal remains a plan. Only this additional performance
    // (after both agendas and the day's exchanges) settles the booking.
    path.scenes.push({ left, right, day, thread: path.scenes.length, readings: [], repeat: false,
      appointment: { agreed: date.plans[0].day, actions },
      cause: kept ? "Evening · They spent their reserved time together."
        : "Evening · The shared plan was cancelled.",
      question: kept ? `Does ${who(left)} ask for another evening together or wait for ${who(right)} to ask?`
        : `After the cancellation, does ${who(left)} suggest another date or make separate plans?` });
    for (const update of legacy!.complete(date, actions)) {
      const { source, day, outcome } = update;
      const s = steps.find(x => x.actor === source.actor)!;
      const own = events.find(e => e.actor === source.actor);
      note(s, { type: "attendance", day, partner: source.partner, act: outcome === "together"
        ? "together" : own?.act === "cancelled" ? "cancelled" : "withdrawn" });
      explain(s, update);
    }
  }
  return { choose, witnessed, attend };
}
