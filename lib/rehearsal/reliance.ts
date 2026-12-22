// Offline, director-only comparison. A checker's reliance on one person's
// word never edits general trust, willingness to check or the safety record.
import { movement, probe, type Action, type Values } from "./learning";
import { promiseReading, type PromiseThread } from "./promise-evidence";
import { authorizedReport, observedReport } from "./report-delivery";
import { releaseSequence, type ReleaseSetup, type ReviewResult } from "./release-sequence";
import type { Run } from "./types";

const date = (day: number) => Number.isSafeInteger(day) && day > 0;
const valid = (id: string) => typeof id === "string" && !!id && id.trim() === id;

// No deadline or actor policy is necessary to establish work already observed.
export function safetyRecord(path: Run, thread: PromiseThread, beforeDay: number, result?: ReviewResult) {
  const { request, release, checker, requester } = thread;
  if (!date(beforeDay) || checker === requester || ![request, release, checker, requester].every(valid))
    throw Error("Invalid check record");
  const steps = path.steps.filter(s => date(s.day) && s.day < beforeDay).sort((a, b) => a.day - b.day);
  const offered = steps.find(s => s.actor === requester && s.dispatch?.kind === "share" &&
    s.dispatch.request === request && s.dispatch.recipient === checker)?.day;
  const received = offered && steps.find(s => s.actor === checker && s.day > offered && s.inbox?.some(m =>
    m.sender === requester && m.request === request && m.sent === offered))?.day;
  const started = received && steps.find(s => s.actor === checker && s.day > received &&
    s.answer?.kind === "hold" && s.answer.request === request && s.answer.sender === requester)?.day;
  const completed = started && result && result.request === request && result.release === release &&
    date(result.completed) && result.completed > started && result.completed < beforeDay
    ? result.completed : undefined;
  const safety = { offered, received, started, completed };
  const d = result?.dispatch;
  if (!completed || !d || !result || d.sender !== checker || d.id === request ||
      d.sent < completed || d.sent >= beforeDay || !authorizedReport(d, result.permitted, result.mayShowNames))
    return { safety, distribution: undefined, requesterCopy: undefined };

  const recipients = [...d.to, ...d.hidden];
  const copy = (id: string) =>
    observedReport(d, result.permitted, result.mayShowNames, result.deliveries, id, beforeDay);
  const delivered = recipients.flatMap(recipient => {
    const seen = copy(recipient);
    return seen ? [{ recipient, day: seen.day }] : [];
  });
  return { safety, distribution: { sent: d.sent, recipients, delivered }, requesterCopy: copy(requester) };
}

export type RelianceOpportunities = {
  // A separately offered and completed check. Fixed delivery conditions
  // apply only to recipients the checker actually chooses to address.
  followUp?: Omit<ReviewResult, "dispatch"> & {
    day: number; id: string; witness?: string; visible: boolean;
  };
  writtenTerms?: boolean;
  // A personal request to check something unrelated, with its own policy.
  favor?: { id: string; from: string; to: string; sent: number; delivered: number; situation: string };
};

export function relianceReview(
  path: Run, setup: ReleaseSetup, beforeDay: number, opportunities: RelianceOpportunities = {},
) {
  const { thread, people, situation, seed } = setup;
  const { requester, checker } = thread;
  const first = safetyRecord(path, thread, beforeDay, setup.result);
  const { records, observations, reading } = releaseSequence(path, setup, beforeDay).checker;
  const unavailable = { status: "unavailable" } as const;
  const inapplicable = { status: "inapplicable" } as const;
  const free = (day: number) => path.steps.some(s => s.actor === checker && s.day === day &&
    !s.answer && !s.dispatch && !s.nextMove && !s.crossing && !s.cue && !s.feedback?.length &&
    !s.inbox?.length && !s.notices?.length && !s.labReplies?.length) &&
    !path.scenes.some(s => s.day === day && (s.left === checker || s.right === checker));

  function choose(day: number, id: string, context: string, options: Action[]) {
    const candidates = people.filter(p => p.actor === checker && p.situation === context);
    if (candidates.length !== 1) return;
    const { prior, priorities } = candidates[0];
    const aims = priorities.filter(a => a.actor === checker && a.day < day &&
      date(a.day) && valid(a.source) && a.weight > 0 && a.weight <= 100);
    let supported = false;
    const values: Values = {};
    for (const action of options) {
      const value = prior[action];
      if (value === undefined) continue;
      if (!Number.isFinite(value) || Math.abs(value) > 1) throw Error("Invalid checker policy");
      const boost = Math.max(0, ...aims.filter(a =>
        (action === "verify" && a.serves === "evidence") ||
        ((action === "escalate" || action === "confront") && a.serves === "candor")
      ).map(a => a.weight / 400));
      supported ||= boost > 0;
      values[action] = Math.min(1, value + boost);
    }
    if (!supported || values.verify === undefined || Object.keys(values).length < 2) return;
    // Reconstruct at decision time. Later corrections cannot rewrite a choice.
    const evidence = promiseReading(thread, records, observations, day);
    const sign = evidence.verdict === "kept" ? 1 : evidence.verdict === "broken" ? -1 : 0;
    const effect = movement(0, sign, 1, 0);
    const p = { actor: checker, recipient: requester, situation: context, day,
      id: JSON.stringify(["reliance-v1", requester, id]) };
    const baseline = probe(p, seed, values, []);
    const adjusted = { ...values, verify: Math.max(-1, Math.min(1, values.verify + effect)) };
    const on = probe(p, seed, adjusted, []).on;
    return { status: "decided" as const, day, evidence, effect, draw: baseline.draw,
      on, off: baseline.off, changed: on !== baseline.off };
  }

  function route() {
    const job = opportunities.followUp;
    if (!job || job.day >= beforeDay) return inapplicable;
    const { day, id, request, release, permitted, witness, visible } = job;
    if (!date(day) || !free(day) || !valid(id) || !valid(request) || !valid(release) ||
        request === thread.request || id === request || id === thread.request ||
        (first.distribution && first.distribution.sent < day && id === setup.result?.dispatch.id) ||
        !permitted.includes(requester) ||
        (visible && !job.mayShowNames)) return unavailable;
    const next = { checker, requester, request, release };
    const result = (action: Action): ReviewResult => ({
      ...job, dispatch: { id, sender: checker, sent: day, visible, hidden: [],
        to: action === "escalate" && witness ? [requester, witness] : [requester] },
    });
    // Work and permissions predate any decision about distribution.
    const work = safetyRecord(path, next, day, result("verify")).safety;
    if (!first.safety.received || !work.received || work.received <= first.safety.received ||
        !work.completed) return unavailable;
    const options: Action[] = ["verify"];
    if (opportunities.writtenTerms) options.push("confront");
    if (witness && authorizedReport(result("escalate").dispatch, permitted, job.mayShowNames))
      options.push("escalate");
    const choice = choose(day, id, situation, options);
    if (!choice) return { ...unavailable, safety: work };
    const outcome = (action: Action) => ({
      ...safetyRecord(path, next, beforeDay, result(action)),
      requestedWrittenTerms: action === "confront",
    });
    return { ...choice, on: outcome(choice.on), off: outcome(choice.off) };
  }

  const followUp = route();
  function personal() {
    const offer = opportunities.favor;
    if (!offer || offer.delivered >= beforeDay) return inapplicable;
    if (offer.from !== requester || offer.to !== checker || !date(offer.sent) || !date(offer.delivered) ||
        offer.sent >= offer.delivered || !valid(offer.situation) || offer.situation === situation ||
        !valid(offer.id) || offer.id === thread.request) return unavailable;
    const occupied = followUp.status === "decided" ? followUp.day : undefined;
    const step = path.steps.filter(s => s.actor === checker && date(s.day) && s.day > offer.delivered &&
      s.day < beforeDay && s.day !== occupied && free(s.day)).sort((a, b) => a.day - b.day)[0];
    if (!step || (first.distribution && first.distribution.sent < step.day && offer.id === setup.result?.dispatch.id) ||
        (occupied && occupied < step.day && offer.id === opportunities.followUp?.id) ||
        path.steps.some(s => s.actor === checker && s.day < step.day &&
          s.inbox?.some(m => m.request === offer.id && m.sender === requester))) return unavailable;
    const choice = choose(step.day, offer.id, offer.situation, ["wait", "verify"]);
    return choice ? { ...choice, on: choice.on === "verify", off: choice.off === "verify" } : unavailable;
  }

  return { ...first, reading, followUp, favor: personal() };
}
