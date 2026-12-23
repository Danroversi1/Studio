import { communicationDecision, type Habit } from "./communication";
import { selectContact, witnesses } from "./contacts";
import { decisionBook } from "./decision";
import type { Action, Values } from "./learning";
import { retestCalendar, witnessedRequests } from "./retest-schedule";
import type { Actor, Run, Seed, Step, Tactic } from "./types";

type Leaning = { concern: string; action: Action; value: number; days: number[] };
export type Draft = {
  actor: string;
  views: Actor["views"];
  leanings: Leaning[];
  habit?: { value: Habit; days: number[] };
};

// A personal commitment is not evidence of a choice in a research exchange.
const tactic: Partial<Record<Tactic, Action>> = {
  probe: "verify",
  pause: "wait", verify: "verify", consult: "verify", press: "confront",
};
const score = (value: number) => Number.isFinite(value) && value >= 0 && value <= 100;

// Match the evidence scale in decisionBook.observed. Keep unsupported
// actions absent. A staged encounter is never a claim about the film.
export function castDrafts(seed: Seed, path: Run, through: number): Draft[] {
  if (!Number.isSafeInteger(through) || through < seed.day) throw Error("Invalid rehearsal day");
  const cast = new Set(seed.actors.map(a => a.id));
  return seed.actors.map(person => {
    const actor = person.id;
    const own = path.steps.filter(s => s.actor === actor && s.day >= seed.day && s.day <= through);
    const concerns = new Set(person.concerns.map(c => c.id));
    const byConcern = new Map<string, Map<number, Action>>();
    const updates = new Map<number, boolean>();
    for (const step of own) {
      const { day, goal, answer } = step;
      // Missing mail says nothing about a choice to stay quiet.
      if (answer?.kind === "hold" && answer.update && answer.sender !== actor && cast.has(answer.sender) &&
          own.some(s => s.day < day && s.inbox?.some(m =>
            m.sender === answer.sender && m.request === answer.request && m.sent < s.day)))
        updates.set(day, answer.update.send);
      if (!goal || !concerns.has(goal.concern)) continue;
      const seen = path.scenes.some(scene => {
        if (scene.day !== day) return false;
        const peer = scene.left === actor ? scene.right : scene.right === actor ? scene.left : undefined;
        return peer && peer !== actor && cast.has(peer) && scene.readings.some(
          r => r.observer === peer && r.target === actor && r.observed === goal.tactic,
        );
      });
      const choice = tactic[goal.tactic];
      if (!seen || !choice) continue;
      const days = byConcern.get(goal.concern) ?? new Map<number, Action>();
      days.set(day, choice);
      byConcern.set(goal.concern, days);
    }
    const leanings: Leaning[] = [];
    for (const [concern, observed] of byConcern) {
      for (const action of new Set(observed.values())) {
        const days = [...observed.keys()].filter(day => observed.get(day) === action).sort((a, b) => a - b);
        leanings.push({ concern, action, days, value: days.length / (observed.size + 1) });
      }
    }
    const votes = [...updates.values()].reduce((n, send) => n + (send ? 1 : -1), 0);
    const views = person.views.flatMap(({ partner, trust, respect }) =>
      partner !== actor && cast.has(partner) && score(trust)
        ? [{ partner, trust, ...(respect !== undefined && score(respect) && { respect }) }]
        : [],
    );
    return {
      actor, views, leanings,
      ...(votes !== 0 && {
        habit: { value: votes > 0 ? "update_early" as const : "check_first" as const,
          days: [...updates.keys()].sort((a, b) => a - b) },
      }),
    };
  });
}

// A revision can change a number or try a habit. It cannot import an
// encounter from another concern, a reverse rating or a later day.
function sameSources(a: Draft, b: Draft) {
  const sources = (draft: Draft) => JSON.stringify([
    draft.actor,
    draft.views.map(v => [v.partner, v.respect !== undefined]),
    draft.leanings.map(l => [l.concern, l.action, l.days]),
  ]);
  return sources(a) === sources(b) &&
    b.views.every(v => score(v.trust) && (v.respect === undefined || score(v.respect))) &&
    b.leanings.every(l => Number.isFinite(l.value) && Math.abs(l.value) <= 1) &&
    (!b.habit || (["check_first", "update_early"].includes(b.habit.value) &&
      JSON.stringify(a.habit?.days ?? []) === JSON.stringify(b.habit.days)));
}

// Revisit a check the pair actually exchanged in this path. Keep the
// prior observations fixed. Never send evidence to a newly ranked person.
export function pairedChecks(seed: Seed, path: Run, through: number, kept: Draft[]) {
  const prior: Run = {
    steps: path.steps.filter(s => s.day >= seed.day && s.day <= through),
    scenes: path.scenes.filter(s => s.day >= seed.day && s.day <= through),
  };
  const ratings = new Map<string, Draft>();
  for (const source of castDrafts(seed, prior, through)) {
    const edits = kept.filter(d => d.actor === source.actor);
    if (edits.length === 1 && sameSources(source, edits[0])) ratings.set(source.actor, edits[0]);
  }
  const requests = witnessedRequests(seed, prior);
  const calendar = retestCalendar(seed);
  const rows = [];
  for (const receipt of prior.steps) {
    const reader = receipt.actor;
    for (const letter of receipt.inbox ?? []) {
      const sender = letter.sender;
      const match = requests.find(r => r.actor === sender && r.id === letter.request);
      if (!match || sender === reader || match.day >= letter.sent || letter.sent >= receipt.day ||
          !prior.steps.some(s => s.actor === sender && s.day === letter.sent &&
            s.dispatch?.request === match.id && s.dispatch.kind === "share" && s.dispatch.recipient === reader))
        continue;
      const concern = witnesses(prior, match).candidates.get(reader);
      const person = seed.actors.find(a => a.id === reader);
      const origin = seed.actors.find(a => a.id === sender);
      const state = prior.steps.find(s => s.actor === reader && s.day === through);
      if (!origin || !person || !state || !concern || !person.concerns.some(c => c.id === concern)) continue;

      const opening = ratings.get(sender);
      const reviewed = ratings.get(reader);
      const context = { reader, sender, day: receipt.day, concern };
      if (!opening || !reviewed) {
        rows.push({ ...context, skip: "Review both people to compare this exchange." });
        continue;
      }
      const contact = selectContact(prior, match, { ...origin, views: opening.views }, calendar);
      if (contact?.id !== reader || opening.views.some(v => v.partner === reader && v.trust < 50)) {
        rows.push({ ...context, skip: "The opening ratings change this route. No evidence was forwarded." });
        continue;
      }
      const values: Values = {};
      for (const l of reviewed.leanings) {
        if (l.concern !== concern || !["wait", "verify", "confront"].includes(l.action)) continue;
        values[l.action] = l.value;
      }
      if (values.verify === undefined && values.confront === undefined) {
        rows.push({ ...context, skip: "No supported response to this request yet." });
        continue;
      }
      const habit = reviewed.habit?.value;
      const policy = { actor: reader, situation: concern, prior: values };
      const fact = { actor: reader, concern, subject: match.subject, id: match.id, day: receipt.day };
      const repeat = (remember: boolean) => {
        const study = { habits: new Map(habit ? [[reader, habit]] : []), applyPressure: remember };
        const book = decisionBook({
          ...seed, actors: [{ ...person, views: reviewed.views }], relationshipLearning: remember,
          experience: { seed: calendar, subject: match.subject, situation: concern, policies: [policy], trace: [] },
        }, false);
        book.receive(fact);
        // A hypothetical next decision uses the reader's current mood and
        // earlier evidence. It does not advance, rescore or modify the run.
        const step: Step = { ...state, day: through + 1 };
        const choice = book.decide(prior, step, fact, sender, true);
        const update = choice.action === "verify" && communicationDecision(prior, {
          actor: reader, day: step.day,
          answer: { request: JSON.stringify(["repeat", match.id]), kind: "hold", sender, text: "", why: "" },
        }, calendar, study);
        return { action: choice.action, update: update ? update.send : undefined, context: choice.context };
      };
      rows.push({ ...context, off: repeat(false), on: repeat(true) });
    }
  }
  return rows;
}
