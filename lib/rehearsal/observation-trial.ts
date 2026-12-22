// Offline one-lesson comparisons against a previously verified rehearsal.
// Freeze the questions and the control paths before requesting any reading.
import { createHash } from "node:crypto";
import { enact } from "./aftermath";
import { bindWait } from "./self-model";
import type { JudgedWait } from "./silence-reading";
import type { ExchangeUpdate } from "./decision";
import { compareLearning, type Lesson } from "./learning";
import { attributionRequest, attributionSystem, observerInstructions } from "./attribution";
import { consequencePages, replayReading, exchangeOpening, type Perspective } from "./consequence-page";
import { replayExchange, reviewedExchange, type ExchangeInput } from "./exchange-trial";
import type { Run, Seed } from "./types";

const digest = (value: unknown) => createHash("sha256").update(JSON.stringify(value)).digest("hex");
const project = "offline-exchange-v1";
type Parent = ExchangeInput & { comparison: ReturnType<typeof replayExchange> };

function summarize(path: Run, emotional = false) {
  const days = path.steps.flatMap(({ actor, day, observations, nextMove, notices }) =>
    observations || nextMove || notices ? [{ actor, day, observations, nextMove, notices }] : [],
  );
  return {
    pathHash: digest(path),
    // A missing observation by itself is not a behavioral difference.
    behaviorHash: digest({
      ...path,
      steps: path.steps.map(
        ({
          nextMove,
          dispatch,
          answer,
          observations: _seen,
          mistake: _mistake,
          silence: _silence,
          relief: _relief,
          waitingStrain: _strain,
          viewChanges: _views,
          ...s
        }) => ({
          ...s,
          ...(emotional && { stress: undefined, happiness: undefined }),
          nextMove: nextMove && { ...nextMove, why: undefined },
          dispatch: dispatch && { ...dispatch, why: undefined },
          answer: answer && { ...answer, why: undefined },
        }),
      ),
    }),
    days,
  };
}

function checkedSeed(parent: Parent) {
  const original = replayExchange(parent);
  if (digest(original) !== digest(parent.comparison)) throw Error("Different parent trial");
  const checked = reviewedExchange(parent);
  const seed = { ...checked.seed, experience: checked.experience };
  return { seed, original };
}

function prepare(parent: Parent, mode: Perspective) {
  const { seed, original } = checkedSeed(parent);
  const { path, jobs, snapshot } = consequencePages(project, seed, mode);
  const baseline = summarize(path, seed.emotionalFeedback);
  const off = summarize(enact(seed, { learning: false }).path, seed.emotionalFeedback);
  const questions = jobs.map(({ page, input, opening, event }) => ({
    ...(opening.perspective?.interpretSilence && {
      system: attributionRequest(opening, event.receipt.id)!.system,
    }),
    key: page.key,
    input,
    day: page.day,
    kind: page.kind,
    baseline: page.baseline,
    preference: opening.policies[0].prior,
    action: event.action.pick.action,
    without: summarize(enact(seed, { without: event.receipt.id }).path, seed.emotionalFeedback),
  }));
  const run = {
    parent: original.hash,
    snapshot,
    system: mode === "neutral" ? attributionSystem : observerInstructions(seed.relationshipLearning),
    baseline,
    off,
    questions,
  };
  return { seed, preflight: { ...run, fingerprint: digest(run) } };
}

export function prepareObservations(parent: Parent, mode: Perspective = "personal") {
  return prepare(parent, mode).preflight;
}

type Reply = { key: string; input: unknown; reply: unknown };
export function replayObservations(
  parent: Parent,
  recorded: ReturnType<typeof prepareObservations>,
  replies: Reply[],
) {
  // Archived runs retain their original instructions and exact fingerprint.
  const mode = recorded.system === attributionSystem ? "neutral" : "personal";
  const { seed, preflight } = prepare(parent, mode);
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
    const { lesson, path, result } = replayReading(project, seed, q.key, row.reply, mode);
    const outcome = summarize(path, seed.emotionalFeedback);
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

// Local, sequential exercise. The next prompt depends on the path reached so
// far. Never apply an old question's answer to a different action or actor.
function sequence(seed: Seed, rows: Reply[], mode: Perspective) {
  if (!Array.isArray(rows)) throw Error("Missing reading history");
  const readings: ExchangeUpdate[] = [];
  const judgedWaits: JudgedWait[] = [];
  const trace: Lesson[] = [];
  const start = enact(seed);
  let run = start;
  let chain = digest([
    "exchange-sequence-v1",
    seed,
    mode === "personal" ? observerInstructions(seed.relationshipLearning) : attributionSystem,
  ]);
  for (let i = 0; ; i++) {
    const event = run.observations.filter((o) => !o.concurrent)[i];
    if (!event) {
      if (i !== rows.length) throw Error("Unmatched reading");
      return {
        complete: true,
        next: null,
        fingerprint: chain,
        trace,
        ...(seed.interpretSilence && {
          waits: run.path.steps.flatMap((s) =>
            (s.viewChanges ?? []).filter((c) => c.reading).map((c) => ({ actor: s.actor, ...c })),
          ),
        }),
        baseline: summarize(start.path, seed.emotionalFeedback),
        outcome: summarize(run.path, seed.emotionalFeedback),
      };
    }
    const opening = exchangeOpening(seed, run.path, event, mode);
    const job = attributionRequest(opening, event.receipt.id);
    if (!job) throw Error("Missing witnessed exchange");
    const key = digest([
      chain,
      opening,
      job.input,
      ...(opening.perspective?.interpretSilence ? [job.system, job.schema] : []),
    ]);
    if (i === rows.length) {
      // The blind reader sees only system + input, never the private key,
      // the trace, the model's prior answers or a hypothetical later day.
      return {
        complete: false,
        next: { key, system: job.system, schema: job.schema, input: job.input },
        fingerprint: chain,
        trace,
      };
    }
    const row = rows[i];
    if (!row || row.key !== key || digest(row.input) !== digest(job.input))
      throw Error("Stale or out-of-order reading");
    const parsed = job.parse(row.reply);
    const impression = job.expectation(row.reply);
    if (impression) judgedWaits.push(bindWait(seed, run.path, event, impression));
    const [lesson] = compareLearning({ ...opening, attributions: [parsed] }).trace;
    if (lesson.reason === "updated") {
      const { pick, fact } = event.action;
      readings.push({ lesson, concern: fact.concern, route: pick.route });
    }
    if (lesson.reason === "updated" || impression) run = enact(seed, { readings, judgedWaits });
    trace.push(lesson.reason === "updated" ? run.applied.at(-1)!.lesson : lesson);
    chain = digest([key, row.reply, trace.at(-1)]);
  }
}

export function replaySequence(parent: Parent, rows: Reply[], mode: Perspective = "personal") {
  const { seed } = checkedSeed(parent);
  return sequence(seed, rows, mode);
}

// Fresh private rehearsals support several independent report versions.
// Do not import a prior review for unrelated evidence.
export function readSequence(seed: Seed, rows: Reply[], mode: Perspective = "personal") {
  if (!seed || "experience" in seed) throw Error("Expected an unreviewed rehearsal");
  return sequence(seed, rows, mode);
}
