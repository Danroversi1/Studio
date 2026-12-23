import { exchangeCost, viewBefore, type ViewChange } from "./exchange-memory";
import { stressMistake } from "./lapse";
import {
  feasible,
  movement,
  preferred,
  probe,
  type Action,
  type Choice,
  type Lesson,
  type Policy,
  type Values,
} from "./learning";
import { demandEffect } from "./demand";
import type { CommunicationStudy } from "./communication";
import { retestCalendar } from "./retest-schedule";
import { pairedEdition, thirdEdition, type RetestCase, type RetestRequest } from "./retests";
import type { Actor, Run, Seed, Step } from "./types";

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
type History = {
  actor: string;
  concern: string;
  prior: Values;
  trace: Lesson[];
  origin: string;
  seed: string;
  situation: string;
};
const round = (n: number) => Math.round(n * 1e9) / 1e9;
type Fact = { actor: string; concern: string; subject: string; id: string; day: number };
export type Route = "outside" | "private" | "reader";
export type ContextEffect = { day: number; delta: number; before: Action; after: Action };
export type Pick = {
  context?: ContextEffect;
  action: Action;
  why: string;
  values: Values;
  route: Route;
  situation: string;
  seed: string;
};
export type ExchangeUpdate = { concern: string; route: Route; lesson: Lesson };

// Optional, local replay instrumentation. Never part of Seed, Run or a
// character's memory. Controls can withhold credit, never prescribe an act.
export type DecisionAudit = {
  goals?: import("./goal-policy").GoalPolicy;
  omitLesson?: string;
  ignorePreferencesAt?: { actor: string; day: number };
  lessons: Lesson[];
  decisions: {
    choice: Choice;
    fact: DecisionFact;
    action: Action;
    kind: "dispatch" | "answer" | "nextMove";
    route: Route;
    lapse: boolean;
    contextDelta: number;
    urgency: number;
    ranked: Values;
  }[];
};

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
      !seen || seen.observed === "plan" ||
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

// One temporary cost per outward option. The isolated re-offer uses this
// same comparison, including the original exploration and tie draws.
export function rankExchange(
  choice: Choice,
  person: Actor,
  step: Step,
  prior: ViewChange | undefined,
  route: Route,
): { ranked: Choice; context?: ContextEffect } {
  if (
    !prior ||
    choice.explore ||
    choice.recipient !== prior.partner ||
    choice.actor !== person.id ||
    step.actor !== person.id ||
    prior.day >= step.day
  )
    return { ranked: choice };
  const delta = exchangeCost(person, step, prior, route === "reader");
  const after = { ...choice.after };
  if (!delta || (after.confront == null && (route !== "outside" || after.verify == null)))
    return { ranked: choice };
  if (after.confront != null) after.confront = round(after.confront + delta);
  if (route === "outside" && after.verify != null) after.verify = round(after.verify + delta);
  const on = preferred(after, choice.tieOrder);
  return {
    ranked: { ...choice, after, on },
    context: { day: prior.day, delta, before: choice.on, after: on },
  };
}

export function decisionBook(
  seed: Seed,
  learning: boolean,
  paired?: number,
  extension?: number,
  study?: CommunicationStudy,
  audit?: DecisionAudit,
) {
  const second = paired === undefined ? undefined : pairedEdition(paired);
  const third = extension === undefined ? undefined : thirdEdition(extension);
  const histories = new Map<string, History>();
  const seen = new Set<string>();
  const updates: ExchangeUpdate[] = [];

  // Start from the latest lab evidence, then carry forward the actual
  // movement earned on this route. An outside setback must not erode a
  // private check. Receipt processing includes today, decisions stop yesterday.
  function state(row: History, route: Route, through: number) {
    const values: Values = { wait: 0, ...row.prior };
    const lessons: Lesson[] = [];
    if (learning) {
      for (const l of row.trace) {
        if (l.day > through || !l.action || l.after == null) continue;
        values[l.action] = l.after;
        lessons.push(l);
      }
      for (const u of updates) {
        const l = u.lesson;
        if (
          !l.action ||
          l.day > through ||
          l.actor !== row.actor ||
          l.situation !== row.situation ||
          u.concern !== row.concern ||
          (l.action === "verify" && u.route !== route)
        )
          continue;
        const before = values[l.action];
        if (before == null) continue;
        const after = Math.min(1, Math.max(-1, round(before + l.delta)));
        values[l.action] = after;
        lessons.push({ ...l, after });
      }
    }
    return { values, lessons };
  }

  // Lab receipts for the same actor and action are booked first. Do not
  // spend a fresh exchange budget in that situation on the same day.
  function taskConflict(row: History, action: Action, day: number) {
    return (
      learning &&
      Array.from(histories.values()).some(
        (r) =>
          r.actor === row.actor &&
          r.situation === row.situation &&
          r.trace.some((l) => l.action === action && l.day === day),
      )
    );
  }

  function remember({ concern, route, lesson }: ExchangeUpdate): Lesson {
    const { actor, situation, action, observation, day, confidence, reward } = lesson;
    if (lesson.reason !== "updated") return { ...lesson, delta: 0 };
    if (
      !actor ||
      !situation ||
      !action ||
      !observation ||
      !Number.isSafeInteger(day) ||
      day < 1 ||
      (lesson.decisionDay != null && lesson.decisionDay >= day) ||
      confidence == null ||
      !Number.isFinite(confidence) ||
      confidence <= 0 ||
      confidence > 1 ||
      lesson.basis === "unclear" ||
      (lesson.basis === "timing" && confidence > 0.25) ||
      reward == null ||
      !Number.isFinite(reward) ||
      Math.abs(reward) > 1 ||
      !["private", "outside", "reader"].includes(route)
    )
      throw Error("Invalid exchange reading");
    const row = Array.from(histories.values()).find(
      (r) => r.actor === actor && r.situation === situation && r.concern === concern,
    );
    if (!row) throw Error("Unknown exchange context");
    if ((updates.at(-1)?.lesson.day ?? 0) > day) throw Error("Out-of-order exchange reading");
    if (updates.some((u) => u.lesson.actor === actor && u.lesson.observation === observation))
      throw Error("Duplicate exchange credit");
    if (taskConflict(row, action, day)) throw Error("Concurrent lab feedback");
    const before = state(row, route, day).values[action];
    if (before == null) throw Error("Unavailable exchange action");
    // Movement in either direction spends the same budget, even across
    // separate concerns or verification routes in this situation.
    const spent = round(
      updates.reduce(
        (n, { lesson: l }) =>
          l.actor === actor && l.situation === situation && l.action === action && l.day === day
            ? n + Math.abs(l.delta)
            : n,
        0,
      ),
    );
    const after = learning ? movement(before, reward, confidence, spent) : before;
    const delta = round(after - before);
    const reason = delta ? "updated" : spent >= 0.05 ? "limit" : reward ? "unchanged" : "neutral";
    const effective: Lesson = { ...lesson, before, after, delta, reason };
    if (delta) updates.push({ concern, route, lesson: effective });
    return { ...effective };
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
              actor: fact.actor,
              concern: fact.concern,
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
          : {
              ...observed(path, fact),
              actor: fact.actor,
              concern: fact.concern,
              seed: retestCalendar(seed),
              situation: fact.concern,
              trace: [],
            };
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
    if (audit?.goals) {
      audit.goals.lab(request, fact, status);
      return;
    }
    const reward = status === "different" || status === "consistent" ? 1 : status === "declined" ? -0.5 : 0;
    if (!reward || audit?.omitLesson === fact.id) return;
    const before = row.trace.at(-1)?.after ?? row.prior.verify!;
    const spent = row.trace.filter((l) => l.day === fact.day).reduce((n, l) => n + Math.abs(l.delta), 0);
    const after = movement(before, reward, 0.8, spent);
    if (before !== after) {
      const lesson: Lesson = {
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
      };
      row.trace.push(lesson);
      if (learning) audit?.lessons.push({ ...lesson, decisionDay: request.day });
    }
  }

  function decide(
    path: Run,
    step: Step,
    fact: Fact,
    recipient?: string,
    answer = false,
    outside = false,
    revisit = false,
    urgency = 0,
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
    const ignore = audit?.ignorePreferencesAt;
    const lessons = ignore?.actor === step.actor && ignore.day === step.day
      ? [] : audit?.goals
        ? audit.goals.lessons(step.actor, row.concern, route, step.day, values)
        : state(row, route, step.day - 1).lessons;
    // Pair each reserved comparison's exploration, tie and lapse draws
    // without reseeding the world, first incident or unrelated decisions.
    const reserved = fact.subject === second || fact.subject === third;
    const drawSeed = reserved ? JSON.stringify([row.seed, fact.subject]) : row.seed;
    const choice = probe(p, drawSeed, values, lessons);
    // Only original exchange choices have a consequence trail. Do not
    // reroll a reminder or layer a slip on top of deliberate exploration.
    const person = !revisit ? seed.actors.find((a) => a.id === step.actor) : undefined;
    let prior =
      person && recipient && seed.relationshipLearning
        ? viewBefore(path, step.actor, recipient, step.day)
        : undefined;
    if (prior && route === "reader" && study?.response) {
      // Keep the factual count. Only the outstanding doubt affects the
      // current evidence request. A supportive reading earns no bonus here.
      const effect = study.applyPressure
        ? demandEffect(path, step.actor, prior.partner, step.day, study.response)
        : 0;
      prior = { ...prior, view: { ...prior.view, pressure: Math.max(0, -effect) } };
    }
    const { ranked, context } =
      person && prior
        ? rankExchange(choice, person, step, prior, route)
        : { ranked: choice, context: undefined };
    const slip =
      person && seed.emotionalFeedback === true
        ? stressMistake(
            ranked,
            seed.mistakeSeed ?? drawSeed,
            step.stress,
            person.restStress,
            person.threshold,
          )
        : undefined;
    const mistake = slip && (choice.after[slip.taken] ?? -1) >= 0 ? slip : undefined;
    if (mistake) step.mistake = mistake;
    // An unfinished exchange can make waiting costly. Re-rank only this
    // decision. The ordinary values remain the basis for future learning.
    let action = mistake?.taken ?? ranked.on;
    let effective = ranked.after;
    let pressure = "";
    const confront = choice.after.confront;
    if (
      revisit &&
      seed.emotionalFeedback === true &&
      !choice.explore &&
      Number.isFinite(urgency) &&
      urgency > 0.4 &&
      confront != null &&
      confront >= 0
    ) {
      const cost = Math.min(0.3, (urgency - 0.4) * 0.5);
      effective = { ...choice.after, confront: round(confront + cost) };
      action = preferred(effective, choice.tieOrder);
      pressure = ` The cost of waiting temporarily added ${cost.toFixed(3)} to confronting for this follow-up. Preferences stayed unchanged.`;
    }
    audit?.decisions.push({
      choice, fact: { ...fact }, action, route, kind: revisit ? "nextMove" : answer ? "answer" : "dispatch",
      lapse: !!mistake, contextDelta: context?.delta ?? 0, urgency, ranked: effective,
    });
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
      (context
        ? ` This person’s exchange history through Day ${context.day} adjusted the appeal of asking them by ${context.delta.toFixed(3)} for this decision only.`
        : "") +
      pressure +
      (choice.explore ? " A seeded exploration draw selected " + action + "." : "") +
      (mistake ? " " + mistake.why : "");
    return {
      action,
      why,
      ...(context && { context }),
      values: choice.after,
      route,
      situation: row.situation,
      seed: drawSeed,
    };
  }
  function atReceipt(path: Run, fact: DecisionFact, pick: Pick, day: number) {
    const { row } = history(path, fact);
    const values = { ...pick.values };
    const current = state(row, pick.route, day).values;
    for (const action of Object.keys(values) as Action[]) values[action] = current[action];
    const concurrent = taskConflict(row, pick.action, day);
    return { values, concurrent };
  }
  return { learn, decide, remember, atReceipt, receive: (fact: Fact) => seen.add(fact.id) };
}
export type DecisionFact = Fact;
