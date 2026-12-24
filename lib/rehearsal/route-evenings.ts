// A booked evening supplies its own addressee and a due-day decision for
// each person. No additional reading, general initiation or private disclosure.
import { experience } from "./evening-book";
import { chooseEvening } from "./evening-choice";
import { attendance, due, exchange, replacement, witnessed, type Slot } from "./evening-evidence";
import { answerTime, reserve } from "./intention-book";
import type { Performance, Update } from "./route-experience";
import type { RouteNote } from "./route-watch";
import type { Run, Seed, Step } from "./types";

export function routeEvenings(seed: Seed, note: (step: Step, entry: RouteNote) => void,
  explain: (step: Step, update: Update) => void) {
  const book = experience(true);
  // There is at most one approved home frame. A second conversation while
  // this one is due cannot overwrite the agreement or prove attendance.
  const frame = seed.relationships?.frames.find(f => f.kind === "home");
  let pending: Slot | undefined;
  const dueToday = (day: number) => !!pending && due(pending) === day;
  const held = (plan: Performance) => seed.intentPolicy?.moves.some(m =>
    m.actor === plan.actor && m.concern === plan.concern && m.tactic === "pause") ?? false;

  function agree(a: Performance, b: Performance, steps: Map<string, Step>) {
    if (!frame || pending || a.actor !== frame.other || a.concern !== frame.concern ||
        b.actor !== frame.hub || b.move !== "plan") return false;
    const step = steps.get(a.actor)!;
    const actor = seed.actors.find(p => p.id === a.actor)!;
    const side = frame.policy.other;
    const closing = answerTime(a, b, {
      available: !held(a) && !step.mistake && !step.crossing && step.stress < actor.threshold,
      strained: side.outlook === "strained" || step.stress >= actor.threshold - 10,
      separate: side.behavior === "pursue" && side.knowledge === "knows",
    });
    if (closing) {
      note(step, { type: "closing", day: a.day, partner: a.partner, move: closing.move });
      if (closing.move !== "accept") return false;
    } else if (a.move !== "plan") return false;
    pending = { booking: reserve(a, b, closing) };
    for (const p of pending.booking.plans)
      note(steps.get(p.actor)!, { type: "booking", day: p.day, partner: p.partner, due: pending.booking.due });
    return true;
  }

  function attend(path: Run, steps: Step[]) {
    if (!pending || !frame || !steps.length || due(pending) > steps[0].day) return;
    const slot = pending;
    pending = undefined;
    const day = steps[0].day;
    if (due(slot) !== day) return;
    const [a, b] = slot.booking.plans;
    const today = new Map(steps.filter(s => s.day === day).map(s => [s.actor, s]));
    const decide = (plan: Performance) => {
      const actor = seed.actors.find(p => p.id === plan.actor);
      const step = today.get(plan.actor);
      const concern = actor?.concerns.find(c => c.id === plan.concern);
      if (!actor || !step || !concern) return;
      const side = plan.actor === frame.other ? frame.policy.other : frame.policy.hub;
      // Never override an explicit hold, an active event or a message.
      // Another demand on the person's time can prompt a proposed change.
      const blocked = held(plan) || step.goal?.readingMove?.move === "pause" ||
        !!(step.crossing || step.directorBeats?.length || step.inbox?.length || step.dispatch ||
          step.answer || step.nextMove || step.labReplies?.length || step.feedback?.length || step.notices?.length);
      const busy = !!(step.cue || step.recalled || step.turn?.kind === "respond" ||
        path.scenes.some(s => s.day === day && (s.left === actor.id || s.right === actor.id)));
      return chooseEvening({ actor, step, plan, side, held: blocked, busy, replacement: !!slot.change,
        level: concern.intensity - (day - seed.day) * concern.fade,
        // Daily agendas contain no confirmed future deadlines. Re-evaluate
        // both participants on the replacement day without looking ahead.
        knownConflictTomorrow: false });
    };
    const one = decide(a), two = decide(b);
    if (!one || !two) return;
    const evening = exchange(slot, [one, two]);
    const result = witnessed(evening);
    const updates = book.complete(evening);
    if (result === "unknown") return;
    const [left, right] = [a.actor, b.actor];
    const name = (id: string) => seed.actors.find(p => p.id === id)!.name;
    const scene = { left, right, day, thread: path.scenes.length, readings: [], repeat: false };
    if (result === "moved" || result === "declined") {
      const [offer, reply] = evening.notices;
      if (offer.act !== "proposed" || (reply.act !== "agreed" && reply.act !== "declined"))
        throw Error("Missing change of date");
      if (result === "moved") pending = replacement(evening);
      for (const n of [offer, reply])
        note(today.get(n.from)!, { type: "reschedule", day, partner: n.to, next: n.next,
          act: n.act, reason: offer.reason });
      path.scenes.push({ ...scene, cause: pending
        ? "Evening · Both agreed to move their plans to Day " + offer.next + "."
        : "Evening · They did not agree on a new time.",
        question: pending ? "What will each person set aside to keep the new date?"
          : "Who suggests another time?" });
      return;
    }
    const kept = result === "together";
    const actions = attendance(evening);
    path.scenes.push({ ...scene, appointment: { agreed: a.day, actions },
      cause: kept ? "Evening · They spent their reserved time together." : "Evening · The shared plan was cancelled.",
      question: kept ? `Does ${name(left)} ask for another evening together or wait for ${name(right)} to ask?`
        : `After the cancellation, does ${name(left)} suggest another date or make separate plans?` });
    for (const update of updates) {
      const { actor, partner } = update.source;
      const step = today.get(actor)!;
      const own = evening.notices.find(n => n.from === actor);
      const notice = own ?? evening.notices[0];
      note(step, { type: "attendance", day, partner, act: kept ? "together" : own ? "cancelled" : "withdrawn",
        ...(notice.act === "cancelled" && { reason: notice.reason }) });
      explain(step, update);
    }
  }
  return { book, agree, dueToday, attend };
}
