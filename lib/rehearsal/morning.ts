import { dayReadings, type ReadingIssue } from "./reading-status";
import { actions } from "./drama";
import { routeProjection } from "./route-watch";
import { READINGS, type DirectorBeat } from "./director-beats";
import { storyChoices } from "./choices";
import { changedPerspectives } from "./frames";
import { perspectiveLesson, readingPlan } from "./watch";
import type { Run, Seed, Step, Tactic } from "./types";
import type { Path } from "./writer-packet";

const past: Record<Tactic, string> = {
  probe: "asked what evidence would change the other person’s mind", plan: "asked for a shared commitment",
  press: "pressed for a decision", verify: "asked for evidence", consult: "asked for help", pause: "held back",
};
const acting: Record<Tactic, string> = {
  probe: "asking what evidence would change the other person’s mind", plan: "asking for a shared commitment",
  press: "pressing for a decision", verify: "asking for evidence",
  consult: "asking for help", pause: "holding back",
};

// Only name participants whose step actually received the event. A later
// edit, an unplayable input or a beat scheduled for tomorrow cannot appear.
function landed(steps: Step[], day: number) {
  const events = new Map<string, { beat: DirectorBeat; people: Map<string, string> }>();
  for (const step of steps) {
    for (const beat of step.directorBeats ?? []) {
      if (beat.day !== day || !beat.actors.includes(step.actor)) continue;
      const link = beat.links?.find(l => l.actor === step.actor);
      const entry = events.get(beat.id) ?? { beat, people: new Map<string, string>() };
      entry.people.set(step.actor, link ? READINGS[link.reading] : "General pressure");
      events.set(beat.id, entry);
    }
  }
  return [...events.values()];
}

// Choose an encounter on this day, including a return to an older thread.
// A director can develop the return itself without selecting yesterday's scene.
export function morningPath(seed: Seed, run: Run, day: number): Path | undefined {
  const today = run.steps.filter(s => s.day === day);
  const impacted = new Set(landed(today, day).flatMap(e => [...e.people.keys()]));
  const scenes = run.scenes.filter(s => s.day === day);
  const scene = changedPerspectives(run, day)[0] ?? scenes.find(s => impacted.has(s.left) || impacted.has(s.right))
    ?? scenes.find(s => s.readings.some(r => r.expected !== r.observed)) ?? scenes[0];
  const name = (id: string) => seed.actors.find(a => a.id === id)?.name;
  const stakes = (s: Step) => s.goal ? [{ name: name(s.actor)!, aim: s.goal.aim, kind: s.goal.kind }] : [];
  if (scene) {
    const pair = today.filter(s => s.actor === scene.left || s.actor === scene.right);
    // Turn a repeated encounter's change of tactic into one playable question.
    const request = scene.readings.find(r => r.observed === "consult" && r.expected !== r.observed &&
      pair.some(s => s.actor === r.observer && s.goal?.tactic === "verify"));
    const question = scene.repeat && request
      ? `When ${name(request.target)} asks for help, does ${name(request.observer)} insist on seeing the evidence first?`
      : scene.question;
    return { actor: scene.left, day, scene, question, stakes: pair.flatMap(stakes), followUps: [] };
  }
  const { shortlist, more } = storyChoices(run, seed.actors);
  const opening = [...shortlist, ...more].find(p => p.day === day);
  if (opening) return opening;
  // Do not ask whether an appointment will happen after it has been settled.
  for (const step of seed.routeLearning === true ? today : []) {
    const event = step.routeNotes?.find(n => n.day === day && n.type === "attendance" && name(n.partner));
    if (event?.type !== "attendance") continue;
    const question = event.act === "together"
      ? `Does ${name(step.actor)} ask for another evening together or wait for ${name(event.partner)} to ask?`
      : `After the cancellation, does ${name(step.actor)} suggest another date or make separate plans?`;
    return { actor: step.actor, day, question, stakes: stakes(step), followUps: [] };
  }
  const focus = today.find(s => impacted.has(s.actor)) ?? today.find(s => s.goal?.readingMove?.day === day - 1) ??
    today.find(s => s.turn) ?? today.find(s => s.goal);
  if (!focus) return;
  const question = focus.goal?.readingMove?.day === day - 1
    ? `Does ${name(focus.actor)} keep yesterday’s plan or change course?`
    : focus.goal
      ? `Does ${name(focus.actor)} ${actions[focus.goal.tactic]} now or wait for someone else to move first?`
      : `What would bring ${name(focus.actor)} back into the conversation?`;
  return { day, actor: focus.actor, question, stakes: stakes(focus), followUps: [] };
}

// The brief is a projection for the director. No line here feeds the engine.
export function morningBrief(seed: Seed, run: Run, day: number, previousDate?: string,
  issues?: ReadingIssue[]) {
  const names = new Map(seed.actors.map(a => [a.id, a.name]));
  const name = (id: string) => names.get(id) ?? "Unknown character";
  const today = run.steps.filter(s => s.day === day);
  const yesterday = new Map(run.steps.filter(s => s.day === day - 1).map(s => [s.actor, s]));
  const events = landed(today, day).map(({ beat, people }) => ({
    text: beat.text, participants: [...people].map(([actor, reading]) => ({ name: name(actor), reading })),
  }));
  const scenes = run.scenes.filter(s => s.day === day);
  const readings = scenes.filter(s => !s.perspective).flatMap(s => s.readings);
  const played = scenes.flatMap(scene => scene.perspective?.sides ?? []);
  const changesOfView = changedPerspectives(run, day).flatMap(scene =>
    scene.perspective.sides.filter(side => side.before !== side.after));
  const changes = today.flatMap(s => {
    const prior = yesterday.get(s.actor)?.goal;
    const before = prior?.tactic;
    const after = s.goal?.tactic;
    const lines = changesOfView.filter(side => side.actor === s.actor)
      .map(side => side.action + " " + perspectiveLesson(side, name));
    const r = readings.find(r => r.observer === s.actor && r.expected !== r.observed);
    if (r) {
      const saw = `Expected ${name(r.target)} to ${actions[r.expected]}. ${name(r.target)} ${past[r.observed]} instead.`;
      const outlook = r.nextExpected === r.expected ? "The earlier expectation still holds."
        : r.nextExpected === r.observed ? `${name(s.actor)} expects that again next time.`
        : `${name(s.actor)} now expects ${name(r.target)} to ${actions[r.nextExpected]}.`;
      lines.push(saw + " " + outlook);
    }
    const routes = routeProjection(seed, s, name);
    lines.push(...routes.actions, ...routes.lessons);
    const adopted = routes.plan ?? readingPlan(s, name);
    if (adopted) {
      // Even with no shift in outlook the meeting can have a visible act.
      // Report only the exact pair's staged action, never infer it from a plan.
      const side = played.find(view => view.actor === s.actor && view.partner === s.goal?.readingMove?.partner);
      if (side && side.before === side.after) lines.push(side.action);
      lines.push(adopted);
    } else if (before && after && before !== after) {
      const response = s.goal?.responseTo;
      const why = response?.day === day - 1 ? `After ${name(response.target)} ${past[response.actual]}, ` : "";
      const witnessed = readings.some(r => r.target === s.actor && r.observed === after);
      const move = witnessed ? past[after] : "plans to " + actions[after];
      lines.push(`${why}${name(s.actor)} ${move}${prior.readingMove ? "" : " instead of " + acting[before]}.`);
    }
    const view = s.viewChanges?.find(v => v.day === day);
    if (view) lines.push(`View of ${name(view.partner)} · ${view.why}`);
    if (s.recalled) lines.push(s.recalled.now);
    const reply = s.labReplies?.[0] ?? s.feedback?.[0] ?? s.inbox?.[0] ?? s.notices?.[0];
    if (reply) lines.push(reply.text);
    if (!lines.length) return [];
    return [{ name: name(s.actor), lines }];
  });
  const prompt = morningPath(seed, run, day);
  return {
    opening: !yesterday.size, previousDate: yesterday.size ? previousDate : undefined,
    characterReadings: dayReadings(seed, run, day, issues),
    events, changes, question: prompt?.question ?? "What would break the silence for this cast?",
  };
}

// Earlier snapshots have no source counts. Keep them readable without querying
// the current schedule for an explanation of an earlier result.
type Brief = ReturnType<typeof morningBrief>;
export type Morning = Omit<Brief, "characterReadings"> & { characterReadings?: Brief["characterReadings"] };
