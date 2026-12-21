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
    if (
      step.turn?.kind !== "redirect" ||
      !step.turn.cueChangedAim ||
      !step.goal ||
      !step.cue ||
      inScene.has(step) ||
      step.crossing
    )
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
      question: "Does " + names.get(step.actor) + " put the original plan on hold or finish it first?",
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
  // A message is a scene for its reader. The sender cannot witness a
  // reaction through delivery. Keep the reader's real day and current aim.
  for (const step of run.steps) {
    if (!step.goal || !step.inbox?.length) continue;
    const [letter] = step.inbox;
    choices.push({
      day: step.day,
      actor: step.actor,
      question: letter.question,
      stakes: stakes(step),
      followUps: [],
    });
  }
  choices.sort((a, b) => a.day - b.day);
  if (choices.length <= SHORTLIST) return { shortlist: choices, more: [] };

  // Only evidence at the opening can earn a place. A late repeat cannot
  // promote a minor early meeting. Keep chronological order within each list.
  const ranked = choices.map((choice) => {
    const opening = [steps.get(choice.day + "/" + choice.actor)!];
    if (choice.scene) opening.push(steps.get(choice.day + "/" + choice.scene.right)!);
    return {
      choice,
      crossing: Number(opening.some((s) => s.crossing)),
      intensity: Math.max(...opening.map((s) => s.goal!.intensity)),
      surprises: choice.scene?.readings.filter((r) => r.expected !== r.observed).length ?? 0,
    };
  });
  ranked.sort((a, b) => b.crossing - a.crossing || b.intensity - a.intensity || b.surprises - a.surprises);
  const selected = new Set(ranked.slice(0, SHORTLIST).map((r) => r.choice));
  return { shortlist: choices.filter((c) => selected.has(c)), more: choices.filter((c) => !selected.has(c)) };
}
