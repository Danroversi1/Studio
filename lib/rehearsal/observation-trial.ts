// Offline one-lesson comparisons against a previously verified rehearsal.
// Freeze the questions and the control paths before requesting any reading.
import { createHash } from "node:crypto";
import { enact } from "./aftermath";
import { attributionSystem } from "./attribution";
import { consequencePages, replayReading } from "./consequence-page";
import { replayExchange, reviewedExchange, type ExchangeInput } from "./exchange-trial";
import type { Run } from "./types";

const digest = (value: unknown) => createHash("sha256").update(JSON.stringify(value)).digest("hex");
const project = "offline-exchange-v1";
type Parent = ExchangeInput & { comparison: ReturnType<typeof replayExchange> };

function summarize(path: Run) {
  const days = path.steps.flatMap(({ actor, day, observations, nextMove, notices }) =>
    observations || nextMove || notices ? [{ actor, day, observations, nextMove, notices }] : [],
  );
  return {
    pathHash: digest(path),
    // A missing observation by itself is not a behavioral difference.
    behaviorHash: digest({
      ...path,
      steps: path.steps.map(({ nextMove, dispatch, answer, observations: _seen, ...s }) => ({
        ...s,
        nextMove: nextMove && { ...nextMove, why: undefined },
        dispatch: dispatch && { ...dispatch, why: undefined },
        answer: answer && { ...answer, why: undefined },
      })),
    }),
    days,
  };
}

function prepare(parent: Parent) {
  const original = replayExchange(parent);
  if (digest(original) !== digest(parent.comparison)) throw Error("Different parent trial");
  const checked = reviewedExchange(parent);
  const seed = { ...checked.seed, experience: checked.experience };
  const { path, jobs, snapshot } = consequencePages(project, seed);
  const baseline = summarize(path);
  const off = summarize(enact(seed, { learning: false }).path);
  const questions = jobs.map(({ page, input, opening, event }) => ({
    key: page.key,
    input,
    day: page.day,
    kind: page.kind,
    baseline: page.baseline,
    preference: opening.policies[0].prior,
    action: event.action.pick.action,
    without: summarize(enact(seed, { without: event.receipt.id }).path),
  }));
  const run = { parent: original.hash, snapshot, system: attributionSystem, baseline, off, questions };
  return { seed, preflight: { ...run, fingerprint: digest(run) } };
}

export function prepareObservations(parent: Parent) {
  return prepare(parent).preflight;
}

type Reply = { key: string; input: unknown; reply: unknown };
export function replayObservations(
  parent: Parent,
  recorded: ReturnType<typeof prepareObservations>,
  replies: Reply[],
) {
  const { seed, preflight } = prepare(parent);
  if (digest(recorded) !== digest(preflight)) throw Error("Different preflight");
  if (
    !Array.isArray(replies) ||
    replies.length !== preflight.questions.length ||
    new Set(replies.map((r) => r.key)).size !== replies.length
  )
    throw Error("Incomplete readings");
  const comparisons = preflight.questions.map((q) => {
    const row = replies.find((r) => r.key === q.key);
    if (!row || digest(row.input) !== digest(q.input)) throw Error("Different personal evidence");
    const { lesson, path, result } = replayReading(project, seed, q.key, row.reply);
    const outcome = summarize(path);
    return {
      key: q.key,
      lesson,
      result,
      outcome,
      changedByReading: outcome.behaviorHash !== preflight.baseline.behaviorHash,
      changedByReceipt: preflight.baseline.behaviorHash !== q.without.behaviorHash,
    };
  });
  return { comparisons, hash: digest([preflight.fingerprint, replies, comparisons]) };
}
