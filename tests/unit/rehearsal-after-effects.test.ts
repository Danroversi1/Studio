import assert from "node:assert/strict";
import test from "node:test";
import { enact } from "../../lib/rehearsal/aftermath";
import { consequencePages, replayReading } from "../../lib/rehearsal/consequence-page";
import type { Actor, Exposure, Run, Seed } from "../../lib/rehearsal/types";

// Synthetic boundary case only. The two people are nearly indifferent between
// two actions. No next action, outcome, message or recipient is injected.
function fixture(ask = false, day = 2): Seed {
  const date = "2026-01-01";
  const person = (id: string): Actor => ({
    id,
    name: id,
    role: "supporting",
    threshold: 60,
    scored: false,
    views: [],
    stress: 0,
    happiness: 0,
    restStress: 0,
    restHappiness: 0,
    rate: 0,
    concerns: [
      {
        id,
        title: "Missed warning",
        test: "An independent review confirms the result.",
        kind: "Fear",
        intensity: 60,
        fade: 0,
      },
    ],
  });
  const report = (actor: string, day: number): Exposure => ({
    actor,
    day,
    through: date,
    coverage: true,
    surveys: [],
    cues: [
      {
        id: "report-1",
        subject: "topic",
        title: "Monitoring",
        date,
        concern: actor,
        type: "Report",
        reason: "lead",
        angle: "evaluation",
        effect: "uncertain",
        stress: 0,
        happiness: 0,
      },
    ],
  });
  return {
    actors: [person("reader"), person("partner")],
    day: 1,
    today: "2026-01-30",
    anchor: date,
    regions: [],
    exposures: [report("reader", day), report("partner", day - 1)],
    experience: {
      seed: "fixture",
      subject: "report-1",
      situation: "test",
      trace: [],
      policies: [
        {
          actor: "reader",
          situation: "test",
          prior: ask ? { verify: 0.24, confront: 0.25 } : { verify: 0.25, wait: 0.24 },
        },
        { actor: "partner", situation: "test", prior: ask ? { confront: 1 } : { verify: 1 } },
      ],
    },
  };
}

const through = (path: Run, day: number) => path.steps.filter((s) => s.day <= day);
const moves = (path: Run) => path.steps.filter((s) => s.nextMove);
const notices = (path: Run) => path.steps.filter((s) => s.notices);

function compare(seed: Seed, kind: "silence" | "ask") {
  const { jobs, path } = consequencePages("film", seed);
  const job = jobs.find((j) => j.page.kind === kind && j.event.receipt.actor === "reader");
  assert.ok(job);
  const { page } = job;
  const review = {
    choice: 1,
    basis: kind === "silence" ? "timing" : "observed",
    confidence: kind === "silence" ? "tentative" : "plausible",
    quote: page.text,
    belief:
      kind === "silence"
        ? "I think asking for a check got me nowhere."
        : "I think my challenge added another task to my list.",
    effects: ["cost"],
  };
  const { result, lesson, path: learned } = replayReading("film", seed, page.key, review);
  assert.equal(lesson.reason, "updated");
  assert.equal(lesson.action, kind === "silence" ? "verify" : "confront");
  assert.equal(lesson.before, 0.25);
  assert.ok(lesson.after! < 0.24);
  assert.deepEqual(through(learned, page.day), through(path, page.day));
  assert.deepEqual(enact(seed).path, path);
  const { fact, pick } = job.event.action;
  const reading = { lesson, concern: fact.concern, route: pick.route };
  assert.deepEqual(enact(seed, { reading, learning: false }).path, path);
  assert.deepEqual(enact(seed, { reading }).path, learned);
  assert.ok(!("error" in result));
  return { page, path, result, learned };
}

test("A tentative misreading of silence suppresses an actual reminder and its next-day delivery", () => {
  const seed = fixture();
  const { page, path, learned, result } = compare(seed, "silence");
  assert.equal(page.day, 10);
  assert.equal(path.steps.find((s) => s.dispatch)?.dispatch?.kind, "share");
  assert.equal(path.steps.find((s) => s.answer)?.answer?.kind, "hold");
  assert.equal(result.timing, true);
  assert.equal(result.changed, true);
  assert.deepEqual(
    moves(path).map((s) => [s.day, s.nextMove?.recipient]),
    [[11, "partner"]],
  );
  assert.deepEqual(
    moves(learned).map((s) => [s.day, s.nextMove?.recipient]),
    [[11, undefined]],
  );
  assert.equal(result.next?.text, moves(learned)[0].nextMove?.text);
  assert.deepEqual(
    notices(path).map((s) => [s.actor, s.day]),
    [["partner", 12]],
  );
  assert.equal(notices(path)[0].notices![0].text, page.baseline?.text);
  assert.deepEqual(notices(learned), []);
  const noObservation = enact(seed, { without: moves(path)[0].nextMove!.receipt }).path;
  assert.deepEqual(moves(noObservation), []);
  assert.deepEqual(notices(noObservation), []);
});

test("A perceived cost of challenging can turn a counterrequest into a private check", () => {
  const { page, path, learned, result } = compare(fixture(true), "ask");
  assert.equal(page.day, 10);
  assert.equal(result.changed, true);
  assert.equal(moves(learned)[0].nextMove?.recipient, undefined);
  assert.deepEqual(
    moves(path).map((s) => [s.actor, s.day, s.nextMove?.recipient]),
    [["reader", 11, "partner"]],
  );
  assert.deepEqual(
    notices(path).map((s) => [s.actor, s.day, s.notices![0].sent]),
    [["partner", 12, 11]],
  );
  assert.equal(notices(path)[0].notices![0].text, page.baseline?.text);
  // A real return arrives exactly on the reader's timeout day.
  const unanswered = (p: Run) =>
    p.steps.some((s) => s.actor === "partner" && s.observations?.some((o) => o.kind === "silence"));
  assert.equal(unanswered(path), false);
  assert.equal(unanswered(learned), true);
  assert.deepEqual(
    notices(learned).map((s) => [s.actor, s.day]),
    [["reader", 14]],
  );
});

test("A judgment on the final day can change a preference but cannot manufacture a decision", () => {
  const { page, path, learned, result } = compare(fixture(false, 22), "silence");
  assert.equal(page.day, 30);
  assert.equal(result.changed, false);
  assert.equal(page.baseline, undefined);
  assert.equal(result.next, undefined);
  assert.deepEqual(moves(learned), []);
  assert.deepEqual(learned, path);
  assert.deepEqual(consequencePages("film", fixture(false, 23)).jobs, []);
});

const unclear = { choice: 0, basis: "unclear", confidence: "unclear", quote: "", belief: "", effects: [] };

test("The same unanswered message yields the same private prompt whether the reader pauses or carries on", () => {
  const seed = fixture();
  const original = consequencePages("film", seed);
  const edited = structuredClone(seed);
  edited.actors[1].concerns[0].commitment = "Private editorial decision";
  edited.experience!.policies[1].prior = { wait: 1 };
  const other = consequencePages("film", edited);
  const silence = original.jobs.find((j) => j.page.kind === "silence")!;
  const changed = other.jobs.find((j) => j.page.kind === "silence")!;
  assert.equal(original.path.steps.find((s) => s.answer)?.answer?.kind, "hold");
  assert.equal(other.path.steps.find((s) => s.answer)?.answer?.kind, "continue");
  assert.deepEqual(silence.input, changed.input);
  const prompt = JSON.stringify(silence.input);
  assert.match(prompt, /independent check/);
  assert.doesNotMatch(
    prompt,
    /preference|Private editorial|on hold|weight|situation|0\.25|continues|trust|behind/i,
  );
  assert.equal(silence.input.candidates.length, 1);
  assert.notEqual(silence.page.key, changed.page.key);
  assert.throws(() => replayReading("film", edited, silence.page.key, unclear), /changed/);
  assert.throws(() => replayReading("other", seed, silence.page.key, unclear), /changed/);
  const result = replayReading("film", seed, silence.page.key, unclear);
  assert.deepEqual(result.path, original.path);
  assert.equal(result.lesson.reason, "unclear");
  assert.equal(result.result.changed, false);
  const bad = {
    choice: 1,
    basis: "timing",
    confidence: "tentative",
    quote: silence.page.text,
    belief: "I see a delay.",
    effects: ["cost"],
  };
  for (const change of [
    { choice: 2 },
    { quote: "privately on hold" },
    { confidence: "strong" },
    { effects: [] },
  ]) {
    assert.throws(() => replayReading("film", seed, silence.page.key, { ...bad, ...change }), /attribution/);
  }
});

test("A lesson about asking for independent verification does not lower private checking", () => {
  const seed = fixture(true);
  seed.experience!.policies[0].prior = { verify: 0.25, confront: 0.24 };
  const { jobs, path } = consequencePages("film", seed);
  const { page } = jobs.find((j) => j.page.kind === "ask")!;
  const result = replayReading("film", seed, page.key, {
    choice: 1,
    basis: "observed",
    confidence: "plausible",
    quote: page.text,
    belief: "I made more work for myself.",
    effects: ["cost"],
  });
  assert.equal(result.lesson.reason, "updated");
  assert.ok(result.lesson.after! < 0.24);
  assert.match(moves(result.path)[0].nextMove!.text, /checks the records/);
  assert.deepEqual(result.path, path);
});

test("The actor can observe silence even when the first send was lost. Its receipt never reveals delivery", () => {
  const seed = fixture();
  const full = enact(seed);
  const request = full.path.steps.find((s) => s.dispatch)!.dispatch!.request;
  const lost = enact(seed, { undelivered: request });
  assert.deepEqual(
    full.observations.find((e) => e.receipt.kind === "silence")?.receipt,
    lost.observations[0].receipt,
  );
  assert.equal(lost.path.steps.filter((s) => s.inbox || s.answer).length, 0);
  assert.equal(lost.observations.length, 1);
  assert.deepEqual(moves(lost.path), moves(full.path));
  assert.equal(notices(lost.path).length, 1);
  assert.doesNotMatch(notices(lost.path)[0].notices![0].text, /differed|timing|monitoring|learn/i);
});
