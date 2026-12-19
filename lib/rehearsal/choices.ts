import type { Actor, Goal, Run, Scene, Step, Tactic } from "./types";

export const SHORTLIST = 5;
export type Moment = { day: number; actor: string; scene?: Scene };
type Choice = Moment & {
  question: string;
  stakes: { name: string; kind: Goal["kind"]; aim: string }[];
  followUps: Moment[];
};

// Propose a piece of staging. Concern wording stays in the director's
// separate context and is never put into either character's mouth.
const order: Tactic[] = ["press", "verify", "consult", "pause"];
function encounter(a: string, x: Goal, b: string, y: Goal) {
  if (x.tactic === y.tactic)
    return `Do ${a} and ${b} agree on what would change their minds, or part ways here?`;
  if (order.indexOf(x.tactic) > order.indexOf(y.tactic)) return encounter(b, y, a, x);
  if (x.tactic === "press") {
    if (y.tactic === "verify")
      return `Does ${b} give ${a} an answer now or insist on seeing the evidence first?`;
    if (y.tactic === "consult")
      return `Does ${a} give ${b} time to ask for help or demand an answer in private?`;
    return `Does ${a} insist on a promise or let ${b} walk away?`;
  }
  if (x.tactic === "verify") {
    if (y.tactic === "consult")
      return `Do ${a} and ${b} bring in someone they trust or test the evidence themselves?`;
    return `Does ${a} ask ${b} for proof now or let the question hang between them?`;
  }
  return `Does ${a} ask ${b} for help or take the decision on alone?`;
}

export function storyChoices(run: Run, actors: Pick<Actor, "id" | "name">[]) {
  const names = new Map(actors.map((a) => [a.id, a.name]));
  const steps = new Map(run.steps.map((s) => [s.day + "/" + s.actor, s]));
  const inScene = new Set<Step>();
  const openings = new Map<number, Choice>();
  const choices: Choice[] = [];
  const stakes = (step: Step) =>
    step.goal ? [{ name: names.get(step.actor)!, kind: step.goal.kind, aim: step.goal.aim }] : [];

  for (const scene of run.scenes) {
    const { day, left, right, thread } = scene;
    const a = steps.get(day + "/" + left)!;
    const b = steps.get(day + "/" + right)!;
    const moment = { day, actor: left, scene };
    inScene.add(a);
    inScene.add(b);
    if (scene.repeat) {
      openings.get(thread)!.followUps.push(moment);
      continue;
    }
    const choice: Choice = {
      ...moment,
      question: encounter(names.get(left)!, a.goal!, names.get(right)!, b.goal!),
      stakes: [...stakes(a), ...stakes(b)],
      followUps: [],
    };
    openings.set(thread, choice);
    choices.push(choice);
  }

  // A crossing already staged with a partner belongs to that encounter.
  // A new solo choice needs a live objective, not just a score fluctuation.
  for (const step of run.steps) {
    if (!step.crossing || !step.goal || inScene.has(step)) continue;
    choices.push({
      day: step.day,
      actor: step.actor,
      question: "Should " + names.get(step.actor) + " walk away for now or ask someone to step in?",
      stakes: stakes(step),
      followUps: [],
    });
  }
  choices.sort((a, b) => a.day - b.day);
  return { shortlist: choices.slice(0, SHORTLIST), more: choices.slice(SHORTLIST) };
}
