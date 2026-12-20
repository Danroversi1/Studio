// Offline, one intervention at a time. No browser, provider or new appraisal.
import { createHash } from "node:crypto";
import { storyChoices } from "./choices";
import { prepareConsequences, replayConsequences, type Review } from "./consequence-trial";
import { run } from "./engine";
import { followRetests } from "./exchange";
import type { Experience } from "./decision";
import type { Plan } from "./sensitivity";
import type { Run, Seed } from "./types";

const digest = (data: unknown) => createHash("sha256").update(JSON.stringify(data)).digest("hex");
export type ExchangeInput = {
  seed: Seed;
  plan: Plan;
  prepared: ReturnType<typeof prepareConsequences>;
  replies: Review[];
  result: ReturnType<typeof replayConsequences>;
};

export function reviewedExchange({ seed, plan, prepared, replies, result }: ExchangeInput) {
  // Reproduce the preflight and the exact review. Never import an executable
  // action, recipient, goal score or world calendar from a trial summary.
  if (seed.experience) throw Error("Expected the original rehearsal");
  const baseline = prepareConsequences(seed, plan);
  if (digest(baseline) !== digest(prepared)) throw Error("Different preflight");
  const prior = replayConsequences(baseline, replies);
  if (digest(prior) !== digest(result)) throw Error("Different comparison");
  const { links } = baseline.audit;
  if (links.length !== 1) throw Error("Expected one tracked retest reply");
  const [link] = links;
  const decision = plan.opening.decisions.find((a) => a.id === link.decision)!;
  const { actor, day, situation } = decision;
  const opportunity = prior.choices.find((c) => c.id === link.probe);
  const receipt = baseline.audit.plan.opening.observations.find((o) => o.id === link.receipt)!;
  const control = prior.controls[0].choices.find((c) => c.id === link.probe);
  if (
    !opportunity ||
    !control ||
    opportunity.actor !== actor ||
    opportunity.day !== receipt.day + 1 ||
    opportunity.situation !== situation ||
    opportunity.fact !== receipt.id
  )
    throw Error("No isolated next-day policy check");

  const request = link.request;
  const record = baseline.audit.cases.find((r) => r.deliveries.some((d) => d.request === request))!;
  // A second update on the same day could share the credit cap with
  // the receipt. Dropping a row would then be an invalid intervention.
  if (
    prior.trace.some(
      (l) =>
        l.reason === "updated" &&
        l.actor === actor &&
        l.situation === situation &&
        l.day === receipt.day &&
        l.observation !== receipt.id,
    )
  )
    throw Error("Concurrent learning on the reply day");
  const experience: Experience = {
    subject: record.subject,
    situation,
    seed: plan.opening.seed,
    policies: plan.opening.policies,
    prefix: prior.trace.filter((l) => l.day < receipt.day),
    probe: { id: opportunity.id, fact: receipt.id, day: opportunity.day },
    trace: prior.trace.filter((l) => l.observation === receipt.id),
  };
  return { seed, experience, opportunity, actor, request, day, prior, receipt };
}

export function replayExchange(input: ExchangeInput) {
  const { seed, experience, opportunity, actor, request, day, prior, receipt } = reviewedExchange(input);
  // The check above certifies the history. Select actions again inside
  // each run, after routing, with the options actually open at that point.
  const original = run(seed);
  function summarize(path: Run) {
    const steps = path.steps.flatMap((s, i) => {
      const old = original.steps[i];
      const changed = s.goal?.tactic !== old.goal?.tactic || s.goal?.concern !== old.goal?.concern;
      return changed || s.dispatch || s.inbox || s.labReplies || s.answer || s.feedback
        ? [
            {
              actor: s.actor,
              day: s.day,
              dispatch: s.dispatch,
              answer: s.answer,
              feedback: s.feedback,
              inbox: s.inbox,
              replies: s.labReplies,
              changed,
              before: old.goal?.aim,
              now: s.goal?.aim,
              tactic: s.goal?.tactic,
            },
          ]
        : [];
    });
    const { shortlist, more } = storyChoices(path, seed.actors);
    return {
      pathHash: digest(path),
      // An explanation or score can change without a change in behavior.
      behaviorHash: digest({
        ...path,
        steps: path.steps.map(({ dispatch, answer, ...step }) => ({
          ...step,
          dispatch: dispatch && { ...dispatch, why: undefined },
          answer: answer && { ...answer, why: undefined },
        })),
      }),
      steps,
      scenes: path.scenes.length,
      shortlist: shortlist.map((c) => ({ day: c.day, question: c.question })),
      more: more.map((c) => ({ day: c.day, question: c.question })),
    };
  }

  function trial(history: Experience, options: { learning?: boolean; undelivered?: string } = {}) {
    const path = followRetests({ ...seed, experience: history }, undefined, false, options);
    const event = path.steps.find((s) => s.dispatch?.request === request);
    if (
      event?.day !== opportunity!.day ||
      event.actor !== actor ||
      path.steps.some(
        (s) =>
          s.day <= event.day &&
          (s.inbox || s.answer || s.feedback || (s.dispatch && s.dispatch.request !== request)),
      )
    )
      throw Error("Different execution history");
    return summarize(path);
  }
  const on = trial(experience);
  const off = trial(experience, { learning: false });
  const noLesson = trial({
    ...experience,
    trace: [],
  });
  const undelivered = trial(experience, { undelivered: request });
  const noReceipt = summarize(followRetests({ ...seed, experience }, undefined, false, { omit: request }));
  const browser = summarize(followRetests(seed));
  const browserOff = summarize(followRetests(seed, undefined, false, { learning: false }));
  const output = {
    version: "personal-actions-2",
    parent: prior.replayHash,
    request,
    actor,
    requestDay: day,
    decisionDay: opportunity.day,
    draw: opportunity.draw,
    changedByLearning: on.behaviorHash !== off.behaviorHash,
    changedByLesson: on.behaviorHash !== noLesson.behaviorHash,
    on,
    off,
    noLesson,
    undelivered,
    noReceipt,
    browser,
    browserOff,
  };
  return { ...output, hash: digest(output) };
}
