import { createHash } from "node:crypto";
import { enact, suppliesExample, type Observed } from "./aftermath";
import { selfModel, bindWait, personalEvidence, type SelfModel } from "./self-model";
import { impressions } from "./silence-reading";
import {
  attributionRequest,
  attributionSystem,
  personalReading,
  observerInstructions,
  type Opening,
} from "./attribution";
import { compareLearning } from "./learning";
import type { Run, Seed } from "./types";

type Move = { day: number; text: string };
export type ConsequencePage = {
  key: string;
  actor: string;
  day: number;
  text: string;
  action: string;
  actionDay: number;
  kind: string;
  baseline?: Move;
  self?: SelfModel;
  comparison?: { startingStress: number; originalStress: number };
};
export type ConsequenceResult =
  | { error: string }
  | {
      feeling?: string;
      expectation?: string;
      belief: string;
      reason: string;
      before?: number;
      after?: number;
      next?: Move;
      changed: boolean;
      timing: boolean;
    };

const digest = (x: unknown) => createHash("sha256").update(JSON.stringify(x)).digest("hex");

function nextDecision(run: ReturnType<typeof enact>, event: Observed): Move | undefined {
  const { receipt: r, action: a } = event;
  const direct = run.path.steps.find(
    (s) => s.actor === r.actor && s.day > r.day && s.nextMove?.receipt === r.id,
  );
  if (direct) return { day: direct.day, text: direct.nextMove!.text };
  // A requested comparison may come from a new report with a different
  // policy. Its explicit link is stronger than a shared situation.
  const supplied = run.path.steps.find((s) => suppliesExample(event, s));
  if (supplied) return { day: supplied.day, text: supplied.dispatch!.text };
  // A later inbox decision may be made while a different goal is on
  // the actor's agenda. Use the concern of the evidence actually acted on.
  const later = run.actions.find(
    (x) =>
      x.fact.actor === r.actor &&
      x.step.day > r.day &&
      x.fact.concern === a.fact.concern &&
      x.pick.situation === a.pick.situation,
  );
  if (later) return { day: later.step.day, text: (later.step.dispatch ?? later.step.answer)!.text };
}

// One isolated exchange at a time. There is at most one primary action by
// this person per request. A follow-up cannot be the cause of its own cue.
// All context here is from the actor's side of the original exchange.
export type Perspective = "personal" | "neutral";
export function exchangeOpening(seed: Seed, path: Run, event: Observed, perspective: Perspective): Opening {
  const {
    receipt,
    action: { step, fact, request, pick },
  } = event;
  const { actor, day } = step;
  const { act, known, wording } = personalEvidence(seed, path, event);
  const recipient = step.dispatch?.recipient ?? step.answer?.sender;
  const situation = pick.situation;
  const id = JSON.stringify(["exchange-action", actor, request, day]);
  const aim = JSON.stringify([actor, fact.concern]);
  return {
    ...(perspective === "personal" && {
      perspective: {
        actor,
        observation: receipt.id,
        day: receipt.day,
        silence: receipt.kind === "silence",
        ...(seed.relationshipLearning && { remember: true }),
        ...(seed.relationshipLearning &&
          seed.emotionalFeedback &&
          seed.interpretSilence &&
          receipt.kind === "silence" && { interpretSilence: true }),
        self: selfModel(seed, path, event),
      },
    }),
    seed: pick.seed,
    policies: [{ actor, situation, prior: pick.values }],
    decisions: [
      {
        actor,
        day,
        id,
        situation,
        recipient,
        fact: fact.id,
        action: pick.action,
        performed: act.text,
        aims: [{ id: aim, weight: 1 }],
      },
    ],
    aims: [{ id: aim, actor, day: seed.day, wording }],
    witnesses: [{ actor, day, decision: id }],
    observations: [
      { actor, id: fact.id, day: fact.day, outcome: fact.id, text: known.text },
      { actor, id: receipt.id, day: receipt.day, outcome: receipt.id, text: receipt.text },
    ],
    probes: [],
  };
}

export function consequencePages(project: string, seed: Seed, perspective: Perspective = "personal") {
  const run = enact(seed);
  const { path, observations } = run;
  const snapshot =
    perspective === "neutral"
      ? digest(["exchange-reading-v1", project, seed, attributionSystem, path])
      : digest(["exchange-reading-v2", project, seed, observerInstructions(seed.relationshipLearning), path]);
  // Preserve the observation even when another credit spent part of the
  // action's cap that day. Do not offer an isolated rating in that case.
  const jobs = observations
    .filter((o) => !o.concurrent)
    .map((event) => {
      const { receipt: r, action: a } = event;
      const opening = exchangeOpening(seed, path, event, perspective);
      const question = attributionRequest(opening, r.id);
      if (!question) throw Error("No witnessed action");
      const page: ConsequencePage = {
        key: digest([snapshot, opening, question.input]),
        actor: seed.actors.find((p) => p.id === r.actor)!.name,
        day: r.day,
        text: r.text,
        action: opening.decisions[0].performed!,
        actionDay: r.actionDay,
        kind: r.kind,
        self: opening.perspective?.self,
        baseline: nextDecision(run, event),
      };
      return { event, opening, page, input: question.input };
    });
  return { snapshot, jobs, path, run };
}

// A single optional comparison per sender. Keep the evidence, preferences,
// calendar, partner and draw unchanged. No actor ID or stress from a client.
export function directorReadings(project: string, seed: Seed) {
  const { jobs } = consequencePages(project, seed);
  const items = jobs.map((job) => ({ ...job, seed }));
  if (!seed.emotionalFeedback || seed.afterSend) return items;
  const compared = new Set<string>();
  return items.flatMap((item) => {
    const { receipt, action } = item.event;
    if (
      receipt.kind !== "silence" ||
      action.step.silence ||
      action.step.waitingStrain ||
      compared.has(receipt.actor)
    )
      return [item];
    compared.add(receipt.actor);
    const person = seed.actors.find((p) => p.id === receipt.actor)!;
    const low = person.restStress,
      high = person.threshold - 1;
    const current = action.step.stress;
    if (high <= low || current >= person.threshold) return [item];
    const stress = current < (high + low) / 2 ? high : low;
    const alternative = {
      ...seed,
      afterSend: { actor: receipt.actor, request: receipt.request, day: receipt.actionDay, stress },
    };
    const paired = consequencePages(project, alternative).jobs.find((j) => j.event.receipt.id === receipt.id);
    // A real reply can arrive before the hypothetical wait would expire.
    // Do not invent a second silence or substitute an unrelated decision.
    if (!paired || paired.page.action !== item.page.action) return [item];
    const comparison = { startingStress: stress, originalStress: current };
    return [item, { ...paired, page: { ...paired.page, comparison }, seed: alternative }];
  });
}

// Rebuild before applying even a previously validated reply. A director
// selects a server-generated key, never the actor, evidence, priors or score.
export function replayReading(
  project: string,
  seed: Seed,
  key: string,
  raw: unknown,
  perspective: Perspective = "personal",
) {
  const { jobs, run } = consequencePages(project, seed, perspective);
  const job = jobs.find((j) => j.page.key === key);
  if (!job) throw Error("Rehearsal changed");
  const { event, opening, page } = job;
  const receipt = event.receipt;
  const jobRequest = attributionRequest(opening, receipt.id)!;
  const parsed = jobRequest.parse(raw);
  const impression = jobRequest.expectation(raw);
  const judged = impression && bindWait(seed, run.path, event, impression);
  const [lesson] = compareLearning({ ...opening, attributions: [parsed] }).trace;
  const { fact, pick } = event.action;
  const updated = lesson.reason === "updated";
  const after =
    updated || judged
      ? enact(seed, {
          ...(updated && { reading: { lesson, concern: fact.concern, route: pick.route } }),
          ...(judged && { judgedWaits: [judged] }),
        })
      : run;
  const recorded =
    judged &&
    after.path.steps.some(
      (s) =>
        s.actor === receipt.actor &&
        s.viewChanges?.some((c) => c.request === receipt.request && c.reading?.source === "judge"),
    );
  const next = nextDecision(after, event);
  const changed = page.baseline?.day !== next?.day || page.baseline?.text !== next?.text;
  const reason = updated
    ? lesson.delta < 0
      ? "Less inclined to repeat this action."
      : "More inclined to repeat this action."
    : lesson.reason === "neutral"
      ? "No perceived progress or setback. Preferences stay unchanged."
      : "No supported update. Preferences stay unchanged.";
  const result: ConsequenceResult = {
    ...(impression && {
      expectation:
        impressions[impression].text +
        (recorded
          ? " This reading replaced the local estimate in this comparison."
          : " No unanswered wait was recorded in this comparison."),
    }),
    ...(perspective === "personal" && raw && typeof raw === "object" && Object.hasOwn(raw, "feeling")
      ? { feeling: personalReading(raw).feeling }
      : {}),
    belief: parsed.cause,
    reason,
    before: lesson.before,
    after: lesson.after,
    next,
    changed,
    timing: lesson.basis === "timing",
  };
  return { result, lesson, path: after.path };
}
