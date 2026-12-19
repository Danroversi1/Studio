import type { Actor, Goal, Run, Scene, Step } from "./types";

export const SHORTLIST = 5;
export type Moment = { day: number; actor: string; scene?: Scene };
type Choice = Moment & {
  question: string;
  stakes: { name: string; kind: Goal["kind"]; aim: string }[];
  followUps: Moment[];
};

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
      question: scene.question,
      stakes: [...stakes(a), ...stakes(b)],
      followUps: [],
    };
    openings.set(thread, choice);
    choices.push(choice);
  }

  // A credible competing aim is its own choice when the shift is driven
  // by new evidence. A fading concern alone creates no obligation.
  const turns = new Map<string, Choice>();
  for (const step of run.steps) {
    if (step.turn?.kind !== "redirect" || !step.goal || !step.cue || inScene.has(step) || step.crossing)
      continue;
    const previous = steps.get(step.day - 1 + "/" + step.actor);
    if (!previous?.goal || ![previous.goal.concern, step.goal.concern].includes(step.cue.concern)) continue;
    const key = JSON.stringify([step.actor, ...[previous.goal.concern, step.goal.concern].sort()]);
    const first = turns.get(key);
    if (first) {
      first.followUps.push({ day: step.day, actor: step.actor });
      continue;
    }
    const choice: Choice = {
      day: step.day,
      actor: step.actor,
      question:
        "Does " +
        names.get(step.actor) +
        " put the original plan on hold or finish it first?",
      stakes: [...stakes(previous), ...stakes(step)],
      followUps: [],
    };
    turns.set(key, choice);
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
