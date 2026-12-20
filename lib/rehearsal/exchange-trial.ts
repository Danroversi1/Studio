// Offline, one intervention at a time. No browser, provider or new appraisal.
import { createHash } from "node:crypto";
import { storyChoices } from "./choices";
import { prepareConsequences, replayConsequences, type Review } from "./consequence-trial";
import { run } from "./engine";
import { followRetests } from "./exchange";
import type { Action } from "./learning";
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

export function replayExchange({ seed, plan, prepared, replies, result }: ExchangeInput) {
  // Reproduce the preflight and the exact review. Never import an executable
  // action, recipient, goal score or world calendar from a trial summary.
  const baseline = prepareConsequences(seed, plan);
  if (digest(baseline) !== digest(prepared)) throw Error("Different preflight");
  const prior = replayConsequences(baseline, replies);
  if (digest(prior) !== digest(result)) throw Error("Different comparison");
  const { links } = baseline.audit;
  if (links.length !== 1) throw Error("Expected one tracked retest reply");
  const [link] = links;
  const decision = plan.opening.decisions.find((a) => a.id === link.decision)!;
  const { actor, day, situation, fact } = decision;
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

  // A pair can disambiguate a callback only if it was named in the frozen
  // request-day context. The engine still requires a matching conversation.
  const initial = plan.opening.probes.filter(
    (p) => p.actor === actor && p.situation === situation && p.day === day && p.fact === fact,
  );
  const recipient = initial.length === 1 ? initial[0].recipient : undefined;
  const request = link.request;
  const pair =
    recipient && plan.actors.length === 2 && plan.actors.includes(recipient) && recipient !== actor
      ? { request, actor, recipient }
      : undefined;
  const original = run(seed);
  function summarize(path: Run) {
    const steps = path.steps.flatMap((s, i) => {
      const old = original.steps[i];
      const changed = s.goal?.tactic !== old.goal?.tactic || s.goal?.concern !== old.goal?.concern;
      return changed || s.dispatch || s.inbox || s.labReplies
        ? [
            {
              actor: s.actor,
              day: s.day,
              dispatch: s.dispatch,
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
      steps,
      scenes: path.scenes.length,
      shortlist: shortlist.map((c) => ({ day: c.day, question: c.question })),
      more: more.map((c) => ({ day: c.day, question: c.question })),
    };
  }
  const trial = (action: Action, paired = true) => {
    let used = false;
    const path = followRetests(seed, undefined, false, {
      pair: paired ? pair : undefined,
      policy: (o) => {
        if (o.request !== request) return;
        if (used || o.actor !== actor || o.received !== receipt.day || o.day !== opportunity.day)
          throw Error("Decision date changed");
        used = true;
        return action;
      },
    });
    // This pilot must not borrow choices from a path that already branched.
    if (
      !used ||
      path.steps.some(
        (s) => s.day <= opportunity.day && (s.inbox || (s.dispatch && s.dispatch.request !== request)),
      )
    )
      throw Error("Different execution history");
    return summarize(path);
  };
  const on = trial(opportunity.on);
  const off = trial(opportunity.off);
  const noLesson = trial(control.withoutLesson);
  const noReceipt = summarize(followRetests(seed, undefined, false, { omit: request }));
  // First isolate the contact choice. Then also run the ordinary browser
  // rules, with neither a named contact nor an injected policy decision.
  const openCast = trial(opportunity.on, false);
  const browser = summarize(followRetests(seed));
  // A diagnostic, never an earned lesson or a second chance to pick a story.
  const withheld = opportunity.before.conceal === undefined ? null : trial("conceal");
  const output = {
    version: "personal-actions-1",
    parent: prior.replayHash,
    request,
    actor,
    requestDay: day,
    pair: pair?.recipient,
    decisionDay: opportunity.day,
    draw: opportunity.draw,
    selected: { on: opportunity.on, off: opportunity.off },
    changedByLearning: on.pathHash !== off.pathHash,
    changedByLesson: on.pathHash !== noLesson.pathHash,
    on,
    off,
    noLesson,
    noReceipt,
    withheld,
    openCast,
    browser,
  };
  return { ...output, hash: digest(output) };
}
