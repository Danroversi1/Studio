import assert from "node:assert/strict";
import test from "node:test";
import { execFileSync } from "node:child_process";
import { enact } from "../../lib/rehearsal/aftermath";
import { attributionRequest, attributionSystem, personalSystem } from "../../lib/rehearsal/attribution";
import { readSequence } from "../../lib/rehearsal/observation-trial";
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
  assert.deepEqual(silence.input.self?.correspondent, { name: "partner", trust: null, respect: null });
  assert.doesNotMatch(
    prompt,
    /preference|Private editorial|on hold|weight|situation|0\.25|continues|behind/i,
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

test("A personal reading changes only observer context. The neutral control and prior action stay fixed", () => {
  const seed = fixture();
  const observer = seed.actors[0],
    partner = seed.actors[1];
  observer.stress = 70;
  observer.threshold = 88;
  observer.restStress = 12;
  observer.restHappiness = 20;
  observer.rate = 15;
  observer.views = [{ partner: partner.id, trust: 72, respect: 0 }];
  partner.views = [{ partner: observer.id, trust: 3, respect: 33 }];
  const personal = consequencePages("film", seed);
  const neutral = consequencePages("film", seed, "neutral");
  assert.deepEqual(personal.path, neutral.path);
  const sender = personal.jobs.find((j) => j.page.kind === "silence")!;
  const control = neutral.jobs.find((j) => j.page.kind === "silence")!;
  assert.ok(sender && control);
  const { self, ...visible } = sender.input;
  assert.deepEqual(visible, control.input);
  const current = personal.path.steps.find((s) => s.actor === observer.id && s.day === sender.page.day)!;
  assert.notEqual(current.stress, observer.stress);
  assert.deepEqual(self, {
    restStress: 12,
    restHappiness: 20,
    recoveryPercent: 15,
    breakingPoint: 88,
    currentStress: current.stress,
    correspondent: { name: partner.name, trust: 72, respect: 0 },
    activeConcern: { title: "Missed warning", kind: "Fear", intensity: 60 },
  });
  assert.equal(sender.page.self, self);
  assert.notEqual(control.page.key, sender.page.key);
  assert.equal(attributionRequest(control.opening, control.event.receipt.id)!.system, attributionSystem);
  assert.equal(attributionRequest(sender.opening, sender.event.receipt.id)!.system, personalSystem);
  assert.throws(() => replayReading("film", seed, control.page.key, unclear), /changed/);
  for (const altered of [{ actor: partner.id }, { day: current.day + 1 }, { observation: "someone-else" }]) {
    const copy = structuredClone(sender.opening);
    Object.assign(copy.perspective!, altered);
    assert.throws(() => attributionRequest(copy, sender.event.receipt.id), /observer context/);
  }
  // Profile and relationship text cannot serve as evidence of an outcome.
  assert.throws(
    () =>
      replayReading("film", seed, sender.page.key, {
        choice: 1,
        basis: "observed",
        confidence: "strong",
        quote: "Missed warning",
        effects: ["setback"],
        belief: "I suspect a cost.",
      }),
    /Ungrounded/,
  );
  const other = structuredClone(seed);
  other.actors[1].views[0].respect = 8;
  other.actors[1].restStress = -50;
  other.actors[1].concerns[0].title = "Hidden objective";
  const fixed = consequencePages("film", other).jobs.find((j) => j.page.kind === "silence");
  assert.deepEqual(fixed!.input, sender.input);
});

test("Two different reports can teach the same person twice. Earlier private feedback stays separate", () => {
  const seed = fixture();
  delete seed.experience;
  seed.exposures.push(
    ...seed.exposures.map((e) => ({
      ...e,
      day: e.day + 10,
      cues: e.cues.map((c) => ({ ...c, id: "report-2", subject: "second" })),
    })),
  );
  const answers: Parameters<typeof readSequence>[1] = [];
  let walk = readSequence(seed, answers);
  while (walk.next) {
    const { key, input } = walk.next;
    const reply = input.observation.includes("no answer")
      ? {
          choice: 1,
          basis: "timing",
          confidence: "tentative",
          quote: input.observation,
          belief: "I may be waiting in vain.",
          effects: ["cost"],
        }
      : unclear;
    answers.push({ key, input, reply });
    walk = readSequence(seed, answers);
  }
  assert.equal(walk.complete, true);
  assert.equal(walk.trace.length, 4);
  const lessons = walk.trace.filter((l) => l.reason === "updated");
  assert.deepEqual(
    lessons.map((l) => l.day),
    [10, 19],
  );
  assert.ok(lessons.every((l) => l.actor === "reader"));
  assert.equal(lessons[0].before, 0.54);
  assert.equal(lessons[0].after, 0.514);
  // The second direct lab gain is independent of the earlier -0.026 for asking.
  assert.equal(lessons[1].before, 0.5508);
  assert.equal(lessons[1].after, 0.52453);
  assert.match(walk.outcome!.days.filter((s) => s.nextMove).at(-1)!.nextMove!.why, /Day 10, Day 19/);
  assert.deepEqual(readSequence(seed, structuredClone(answers)), walk);
  assert.throws(() => readSequence(fixture(), []), /unreviewed/);
  const cli = execFileSync(
    process.execPath,
    ["--import", "tsx", "scripts/observation-trial.ts", "fresh-sequence"],
    { input: JSON.stringify({ seed, readings: answers, output: walk }), encoding: "utf8" },
  );
  assert.deepEqual(JSON.parse(cli), JSON.parse(JSON.stringify(walk)));
  assert.throws(() => readSequence(seed, [answers[1]]), /order/);
  assert.throws(() => readSequence(seed, [answers[0], answers[0]]), /order/);
  assert.throws(() => readSequence(seed, [...answers, answers[0]]), /Unmatched/);
  assert.throws(() => readSequence(seed, answers, "neutral"), /order/);
  const revised = structuredClone(answers);
  revised[1].reply = unclear;
  assert.throws(() => readSequence(seed, revised), /order/);
  const other = structuredClone(seed);
  other.actors[0].restStress++;
  assert.throws(() => readSequence(other, answers), /order/);
});
