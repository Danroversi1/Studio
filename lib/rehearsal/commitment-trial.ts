// Private, offline projections. Only the witnessed exchange belongs to
// the opening. A supplied fictional clock and permissions are a separate arm.
import { releaseSequence, type ReleaseSetup } from "./release-sequence";
import { relianceReview, safetyRecord } from "./reliance";
import { trialWorld, type TrialOpening } from "./trial-nine";

type Schedule = { completed: number; sent: number; delivered: number };
export type Exercise = Schedule & {
  source: string; day: number; due: number;
  followUp: Schedule & { witness: string };
};

export function commitmentTrial(opening: TrialOpening, lead: string, exercise?: Exercise) {
  const w = trialWorld(opening, 0);
  const { path } = w.run(w.sample(0), "pressure", "full");
  const { sender: requester, reader: checker, first: request, second } = w.row;
  const { subject: release, situation, policies, seed } = opening.seed.experience;
  const thread = { requester, checker, release, request };
  const people = policies.map(p => ({
    ...p, priorities: opening.priorities.filter(a => a.actor === p.actor),
  }));
  const base = { thread, lead, people, situation, seed };
  const primary = releaseSequence(path, {
    ...base, routes: { ask: false, advise: false, relay: false, tell: false },
  }, 51);
  const work = safetyRecord(path, thread, 51);
  if (!exercise) return { primary, work };

  const { day, due, source, completed, sent, delivered, followUp } = exercise;
  if (![day, due, completed, sent, delivered, followUp.completed, followUp.sent, followUp.delivered]
    .every(n => Number.isSafeInteger(n) && n > 0 && n <= 50) ||
    completed > sent || sent >= delivered || followUp.completed >= followUp.sent ||
    followUp.sent >= followUp.delivered || !source.trim() || followUp.witness !== lead)
    throw Error("Invalid fictional schedule");
  const branch = structuredClone(path);
  const slot = branch.steps.find(s => s.day === day && s.actor === lead);
  if (!slot || slot.cue || slot.crossing || slot.dispatch || slot.answer || slot.nextMove ||
      slot.inbox?.length || slot.feedback?.length || slot.notices?.length || slot.labReplies?.length ||
      branch.scenes.some(s => s.day === day && (s.left === lead || s.right === lead)))
    return { primary, work, unavailable: "No free slot for the hypothetical deadline" };
  // The lead sees a fictional deadline. A request still requires their own choice.
  const id = JSON.stringify(["scenario-clock", source]);
  const setup: ReleaseSetup = {
    ...base,
    deadline: { day, due, source, origin: "actor" },
    routes: { ask: true, advise: true, tell: true, relay: true },
    result: {
      release, request, completed, permitted: [requester], mayShowNames: false,
      dispatch: { id, sender: checker, sent, visible: false, to: [requester], hidden: [] },
      deliveries: [{ id, sender: checker, recipient: requester, day: delivered }],
    },
  };
  const candidate = JSON.stringify(["later-report", source]);
  const options = {
    writtenTerms: true,
    followUp: {
      id: candidate, day: followUp.sent, completed: followUp.completed, request: second, release,
      permitted: [requester, lead], witness: lead, visible: true, mayShowNames: true,
      deliveries: [requester, lead].map(recipient =>
        ({ id: candidate, sender: checker, recipient, day: followUp.delivered })),
    },
  };
  const intervention = { actor: lead, source, day };
  const withClock = { ...setup, fictionalCue: intervention };
  const sequence = releaseSequence(branch, withClock, 51);
  const review = relianceReview(branch, withClock, 51, options);
  const noRequest = releaseSequence(branch, { ...withClock, lost: ["ask"] }, 51);
  const noDisclosure = releaseSequence(branch, { ...withClock, lost: ["tell", "relay"] }, 51);
  return { primary, work, hypothetical: { intervention, sequence, review,
    noRequest: noRequest.recommendation ?? null, noDisclosure: noDisclosure.checker.reading } };
}
