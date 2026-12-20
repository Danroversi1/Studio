import { feasible, movement, probe, type Action, type Lesson, type Policy, type Values } from "./learning";
import { retestCalendar } from "./retest-schedule";
import type { RetestCase, RetestRequest } from "./retests";
import type { Run, Seed, Step } from "./types";

// An offline review supplies dated inputs, never the action to perform.
// Match these against the actual delivery before using any reviewed lesson.
export type Experience = {
  seed: string;
  subject: string;
  situation: string;
  policies: Policy[];
  // Earlier reviewed lessons are identical in the on and no-lesson runs.
  prefix?: Lesson[];
  probe?: { id: string; fact: string; day: number };
  trace: Lesson[];
};
type History = { prior: Values; trace: Lesson[]; origin: string; seed: string; situation: string };
type Fact = { actor: string; concern: string; subject: string; id: string; day: number };
export type Route = "outside" | "private" | "reader";
export type Pick = {
  action: Action;
  why: string;
  values: Values;
  route: Route;
  situation: string;
  seed: string;
};
export type ExchangeUpdate = { concern: string; route: Route; lesson: Lesson };

// A local starting preference is the relative frequency of this person's
// own *witnessed* tactics on the concern, with one unassigned observation.
// A crowd cannot multiply the evidence for an action on the same day.
function observed(path: Run, fact: Fact) {
  const counts = { verify: 0, wait: 0, confront: 0, conceal: 0 };
  const days = new Set<number>();
  for (const scene of path.scenes) {
    if (scene.day > fact.day || days.has(scene.day)) continue;
    const seen = scene.readings.find((r) => r.target === fact.actor && r.observer !== fact.actor);
    if (
      !seen ||
      path.steps.find((s) => s.actor === fact.actor && s.day === scene.day)?.goal?.concern !== fact.concern
    )
      continue;
    const act = seen.observed === "press" ? "confront" : seen.observed === "pause" ? "wait" : "verify";
    days.add(scene.day);
    counts[act]++;
  }
  const prior: Values = {};
  for (const [action, n] of Object.entries(counts)) prior[action as Action] = n / (days.size + 1);
  return {
    prior,
    origin:
      "Based on this character’s own actions across " +
      days.size +
      " earlier encounter day" +
      (days.size === 1 ? "." : "s."),
  };
}

export function decisionBook(seed: Seed, learning: boolean) {
  const histories = new Map<string, History>();
  const seen = new Set<string>();
  // A lesson about asking another person for verification must not reduce
  // the value of checking privately. Keep it separate from task feedback.
  let update: ExchangeUpdate | undefined;
  function remember(next: ExchangeUpdate) {
    if (update) throw Error("Expected one isolated reading");
    update = next;
  }
  function history(path: Run, fact: Fact) {
    const review = seed.experience;
    const policy =
      review?.subject === fact.subject
        ? review.policies.find((p) => p.actor === fact.actor && p.situation === review.situation)
        : undefined;
    const key = JSON.stringify([fact.actor, fact.concern, policy ? fact.subject : null]);
    let row = histories.get(key);
    if (!row) {
      row =
        policy && review
          ? {
              prior: policy.prior,
              seed: review.seed,
              situation: review.situation,
              trace: (review.prefix ?? []).filter(
                (l) =>
                  l.actor === fact.actor &&
                  l.situation === review.situation &&
                  l.reason === "updated" &&
                  l.day < fact.day,
              ),
              origin: "Uses this character’s frozen preferences.",
            }
          : { ...observed(path, fact), seed: retestCalendar(seed), situation: fact.concern, trace: [] };
      histories.set(key, row);
    }
    return { row, review: policy ? review : undefined };
  }

  function learn(path: Run, request: RetestRequest, fact: Fact, status: RetestCase["status"]) {
    if (seen.has(fact.id)) return;
    seen.add(fact.id);
    const { row, review } = history(path, fact);
    if (review) {
      row.trace.push(
        ...review.trace.filter(
          (l) =>
            l.reason === "updated" &&
            l.actor === fact.actor &&
            l.situation === row.situation &&
            l.observation === fact.id &&
            l.day === fact.day,
        ),
      );
      return;
    }
    // No inference about the headline or moral progress. This browser-only
    // signal measures one task the actor initiated: obtaining a usable pair.
    // Multiple observed requests for evidence make attribution ambiguous.
    if (
      path.scenes.some(
        (s) =>
          s.day > request.day &&
          s.day < fact.day &&
          s.readings.some((r) => r.target === fact.actor && r.observed === "verify") &&
          path.steps.some(
            (t) => t.actor === fact.actor && t.day === s.day && t.goal?.concern === fact.concern,
          ),
      )
    )
      return;
    const reward = status === "different" || status === "consistent" ? 1 : status === "declined" ? -0.5 : 0;
    if (!reward) return;
    const before = row.trace.at(-1)?.after ?? row.prior.verify!;
    const spent = row.trace.filter((l) => l.day === fact.day).reduce((n, l) => n + Math.abs(l.delta), 0);
    const after = movement(before, reward, 0.8, spent);
    if (before !== after)
      row.trace.push({
        decision: request.id,
        observation: fact.id,
        actor: fact.actor,
        situation: row.situation,
        action: "verify",
        day: fact.day,
        reason: "updated",
        delta: after - before,
        confidence: 0.8,
        reward,
        before,
        after,
      });
  }

  function decide(
    path: Run,
    step: Step,
    fact: Fact,
    recipient?: string,
    answer = false,
    outside = false,
    revisit = false,
  ): Pick {
    if (step.day <= fact.day || step.actor !== fact.actor || !seen.has(fact.id))
      throw Error("Unseen exchange");
    const { row, review } = history(path, fact);
    const frozen = review?.probe;
    const p = {
      id:
        !answer && frozen?.fact === fact.id && frozen.day === step.day
          ? frozen.id
          : JSON.stringify([answer ? "answer" : "follow-up", fact.actor, row.situation, step.day]),
      day: step.day,
      actor: fact.actor,
      situation: row.situation,
      fact: fact.id,
      recipient,
    };
    const values = feasible(
      p,
      row.prior,
      new Map([
        [
          fact.id,
          {
            id: fact.id,
            actor: fact.actor,
            day: fact.day,
            outcome: fact.subject,
            text: "Received comparison",
          },
        ],
      ]),
    );
    // There is no proven route to a superior. A reader can request evidence,
    // stop to check it, or continue. They cannot hide a fact from its sender.
    delete values.escalate;
    if (answer || revisit) delete values.conceal;
    const route: Route = answer ? "reader" : outside ? "outside" : "private";
    const lessons = learning ? [...row.trace] : [];
    if (learning && update && update.concern === fact.concern) {
      const l = update.lesson;
      if (
        l.actor === fact.actor &&
        l.situation === row.situation &&
        l.day < step.day &&
        (l.action !== "verify" || route === update.route) &&
        l.action &&
        values[l.action] != null
      ) {
        // Apply just the earned difference on top of any newer lab evidence.
        const current = probe(p, row.seed, values, lessons).after[l.action]!;
        lessons.push({ ...l, after: Math.min(1, Math.max(-1, Math.round((current + l.delta) * 1e9) / 1e9)) });
      }
    }
    const choice = probe(p, row.seed, values, lessons);
    const action = choice.on;
    const details = Object.entries(choice.after)
      .map(([k, v]) => k + " " + v.toFixed(3))
      .join(", ");
    const learned = choice.lessons.length
      ? " Includes feedback received on " +
        lessons
          .filter((l) => choice.lessons.includes(l.observation))
          .map((l) => "Day " + l.day)
          .join(", ") +
        "."
      : "";
    const why =
      row.origin +
      " " +
      details +
      "." +
      learned +
      (choice.explore ? " A seeded exploration draw selected " + action + "." : "");
    return { action, why, values: choice.after, route, situation: row.situation, seed: row.seed };
  }
  function atReceipt(path: Run, fact: DecisionFact, pick: Pick, day: number) {
    const { row } = history(path, fact);
    const values = { ...pick.values };
    let concurrent = false;
    if (learning)
      for (const l of row.trace) {
        if (l.reason !== "updated" || !l.action || l.day > day || values[l.action] === undefined) continue;
        values[l.action] = l.after;
        if (l.action === pick.action && l.day === day) concurrent = true;
      }
    return { values, concurrent };
  }
  return { learn, decide, remember, atReceipt, receive: (fact: Fact) => seen.add(fact.id) };
}
export type DecisionFact = Fact;
