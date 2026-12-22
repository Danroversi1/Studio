import { communicationOpening, communicationHistory } from "../../lib/rehearsal/communication-trial";
import { GradedSample } from "../../lib/rehearsal/graded-sample";
import type { DemandStudy } from "../../lib/rehearsal/demand";
import { chooseUpdate } from "../../lib/rehearsal/acknowledgment";
import { checkBeforeDelivery } from "../../lib/rehearsal/acknowledgment-trial";
import { bindWait } from "../../lib/rehearsal/self-model";
import { decisionBook } from "../../lib/rehearsal/decision";
import { comparableReport } from "../../lib/rehearsal/relationship-trial";
import assert from "node:assert/strict";
import test from "node:test";
import { execFileSync } from "node:child_process";
import { enact } from "../../lib/rehearsal/aftermath";
import { attributionRequest, attributionSystem, personalSystem } from "../../lib/rehearsal/attribution";
import { readSequence } from "../../lib/rehearsal/observation-trial";
import {
  consequencePages,
  directorReadings,
  replayReading,
  exchangeOpening,
} from "../../lib/rehearsal/consequence-page";
import { alertness, waitingStress } from "../../lib/rehearsal/silence";
import type { Actor, Exposure, Run, Seed, Step } from "../../lib/rehearsal/types";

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
    { basis: "observed", confidence: "strong" },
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
    currentHappiness: current.happiness,
    otherActiveConcerns: [],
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

test("Two private views of the same silence can lead to different actions without learning or a new send", () => {
  const seed = fixture();
  seed.emotionalFeedback = true;
  seed.actors[0].rate = 20;
  seed.experience!.policies[0].prior = { verify: 0.25, confront: 0.15, wait: 0 };
  const fixed = structuredClone(seed);
  const pair = directorReadings("film", seed).filter(
    (j) => j.page.kind === "silence" && j.page.actor === "reader",
  );
  assert.equal(pair.length, 2);
  const [calm, anxious] = pair;
  assert.deepEqual(seed, fixed);
  assert.equal(anxious.page.comparison?.startingStress, 59);
  assert.deepEqual(calm.input.candidates, anxious.input.candidates);
  assert.deepEqual(calm.event.action.step, anxious.event.action.step);
  assert.equal(calm.page.day, calm.page.actionDay + 3);
  assert.equal(anxious.page.day, calm.page.actionDay + 1);
  assert.notEqual(calm.page.key, anxious.page.key);
  const a = enact(calm.seed).path,
    b = enact(anxious.seed).path;
  assert.deepEqual(through(a, calm.page.actionDay), through(b, calm.page.actionDay));
  const response = (p: Run) => p.steps.find((s) => s.silence)!.silence!;
  assert.ok(response(b).rise > response(a).rise);
  assert.notEqual(response(a).reading, response(b).reading);
  assert.match(calm.page.baseline!.text, /still possible/);
  assert.match(anxious.page.baseline!.text, /presses/);
  assert.ok(anxious.page.baseline!.day < calm.page.baseline!.day);
  assert.equal(b.steps.filter((s) => s.silence).length, 1);
  assert.ok(b.steps.every((s) => s.stress < 60 && !s.mistake));
  assert.equal(b.steps.filter((s) => s.actor === "reader").at(-1)!.stress, 4);
  assert.doesNotMatch(JSON.stringify(notices(b)[0].notices), /stress|pressure|feeling|threshold|0\.15/i);
  assert.throws(() => replayReading("film", seed, anxious.page.key, unclear), /changed/);
  const feeling = "I keep wondering whether I missed a warning.";
  const result = replayReading("film", anxious.seed, anxious.page.key, { ...unclear, feeling });
  assert.equal(result.result.feeling, feeling);
  assert.equal(result.lesson.reason, "unclear");
  assert.deepEqual(result.path, b);
  for (const invalid of [3, "x".repeat(241), "<script>"]) {
    assert.throws(
      () => replayReading("film", anxious.seed, anxious.page.key, { ...unclear, feeling: invalid }),
      /personal reading/,
    );
  }
  const omitted = enact(anxious.seed, { without: anxious.event.receipt.id }).path;
  assert.ok(!omitted.steps.some((s) => s.silence || s.nextMove));
});

test("A real reply closes the specific wait even if the sender has already worried", () => {
  const seed = fixture(true);
  seed.emotionalFeedback = true;
  const row = directorReadings("film", seed).find((j) => j.page.kind === "ask")!;
  const dispatch = row.event.action.step;
  const high = {
    ...seed,
    afterSend: { actor: dispatch.actor, request: dispatch.dispatch!.request, day: dispatch.day, stress: 50 },
  };
  const path = enact(high).path;
  const own = path.steps.filter((s) => s.actor === dispatch.actor);
  const early = own.find((s) => s.silence)!;
  const reply = own.find((s) => s.feedback)!;
  assert.ok(early.day < reply.day);
  assert.equal(reply.relief?.reason, "answer");
  assert.equal(reply.relief?.drop, early.silence?.rise);
  assert.equal(reply.stress, 50);
  assert.ok(!own.some((s) => s.day >= reply.day && s.silence));
});

test("Waiting compounds only its own capped strain. Good news, reassurance and a matched answer ease it", () => {
  const seed = fixture();
  const person = seed.actors[0];
  const step = (day: number): Step => ({
    actor: person.id,
    day,
    through: null,
    stress: 22,
    happiness: 0,
    burden: 0,
    response: "",
    shift: 0,
    changed: false,
    crossing: false,
  });
  const send = (day: number, request: string): Step => ({
    ...step(day),
    dispatch: { request, kind: "share", recipient: "partner", text: "Sent", why: "Private" },
  });
  const notice = (action: Step, today: Step, concern = person.id) => ({
    step: action,
    concern,
    receipt: {
      actor: person.id,
      day: today.day,
      actionDay: action.day,
      kind: "silence" as const,
      request: action.dispatch!.request,
      id: "x",
      text: "Still waiting.",
    },
  });
  const sent = send(1, "first");
  for (const reason of ["good news", "reassurance", "answer", "unrelated", "decline"] as const) {
    const flow = waitingStress(seed);
    const first = step(4);
    flow.notice(first, [notice(sent, first)]);
    const second = step(5);
    flow.beforeDecisions(second);
    assert.equal(flow.window(step(5)), 3);
    assert.equal(flow.window(second), 2);
    flow.notice(second, [notice(send(3, "second"), second)]);
    assert.ok(second.silence!.rise > first.silence!.rise);
    const next = step(6);
    const cue = seed.exposures[0].cues[0];
    if (reason === "good news") next.cue = { ...cue, concern: "other", happiness: 5 };
    if (reason === "reassurance") next.cue = { ...cue, effect: "lower" };
    if (reason === "decline") next.cue = { ...cue, effect: "lower", stress: 3 };
    if (reason === "answer" || reason === "unrelated")
      next.feedback = [
        { request: "first", from: reason === "answer" ? "partner" : "other", sent: 5, text: "Question" },
      ];
    flow.beforeDecisions(next);
    if (reason === "decline" || reason === "unrelated") {
      assert.equal(next.relief, undefined);
      assert.equal(next.stress, second.stress);
    } else {
      assert.equal(next.relief?.reason, reason);
      assert.ok(next.stress < second.stress && next.stress >= 22);
      if (reason === "answer") assert.equal(next.stress, 22 + second.silence!.rise);
    }
  }
  const flow = waitingStress(seed);
  assert.ok(flow.window({ ...step(5), happiness: 25 }) > flow.window({ ...step(5), happiness: -25 }));
  const near = { ...step(3), stress: 58 };
  flow.notice(near, [notice(sent, near), notice(send(2, "second"), near)]);
  assert.equal(near.stress, 59);
  assert.equal(near.silence?.rise, 1);
  const crossing = { ...step(4), stress: 64 };
  flow.beforeDecisions(crossing);
  flow.notice(crossing, [notice(sent, crossing)]);
  assert.equal(crossing.stress, 64);
  assert.equal(crossing.silence?.rise, 0);
});

test("Memory on and off use identical letters and a concern cannot become a delivery receipt", () => {
  const seed = { ...fixture(), relationshipLearning: true, emotionalFeedback: true };
  const start = structuredClone(seed);
  const on = enact(seed);
  const off = enact({ ...seed, relationshipLearning: false });
  const dispatch = on.path.steps.find((s) => s.dispatch)!;
  const sent = dispatch.dispatch!;
  assert.equal(sent.kind, "share");
  assert.ok(!("recipientConcern" in sent));
  assert.ok(!off.path.steps.some((s) => s.viewChanges));
  assert.deepEqual(
    on.path.steps.flatMap((s) => s.inbox ?? []),
    off.path.steps.flatMap((s) => s.inbox ?? []),
  );
  const waits = on.path.steps.filter((s) => s.viewChanges);
  assert.deepEqual(
    waits.map((s) => [s.actor, s.day, s.viewChanges![0].kind]),
    [["reader", dispatch.day + 3, "waiting"]],
  );
  const lost = enact(seed, { undelivered: sent.request });
  assert.deepEqual(
    lost.path.steps.filter((s) => s.actor === "reader").flatMap((s) => s.viewChanges ?? []),
    waits[0].viewChanges,
  );
  assert.deepEqual(seed, start);
});

test("A close synthetic choice can change after the extra strain of waiting has passed", () => {
  const seed = fixture();
  seed.relationshipLearning = true;
  seed.emotionalFeedback = true;
  seed.actors[0].rate = 100;
  const { path } = enact(seed);
  const earlier = path.steps.find((s) => s.dispatch)!;
  const known = path.steps.find((s) => s.actor === "reader" && s.day === earlier.day + 6)!;
  assert.equal(known.waitingStrain, undefined);
  const future = { ...known, day: known.day + 1 };
  const fact = {
    actor: "reader",
    subject: "report-1",
    concern: "reader",
    id: "new-usable-evidence",
    day: known.day,
  };
  function decide(enabled: boolean, outside: boolean) {
    const book = decisionBook({ ...seed, relationshipLearning: enabled }, true);
    book.receive(fact);
    return book.decide(path, future, fact, "partner", false, outside);
  }
  const normal = decide(false, true),
    withHistory = decide(true, true);
  assert.equal(normal.action, "verify");
  assert.equal(withHistory.action, "wait");
  assert.deepEqual(withHistory.values, normal.values);
  assert.equal(withHistory.context?.delta, -0.044); // The underlying fear still adds four stress points.
  assert.equal(decide(true, false).action, "verify");
  assert.equal(decide(true, false).context, undefined);
});

test("An independent comparison carries the original angles forward without old answers or scoring", () => {
  const seed = fixture();
  for (const e of seed.exposures.slice())
    seed.exposures.push({ ...e, day: e.day + 20, through: "2026-01-21", cues: [] });
  const before = structuredClone(seed);
  const variation = comparableReport(seed, "report-1", 0);
  assert.deepEqual(seed, before);
  const reports = variation.exposures.filter((s) => s.day > 20).flatMap((s) => s.cues);
  assert.equal(reports.length, 2);
  assert.ok(
    reports.every(
      (r) =>
        r.date === "2026-01-21" &&
        r.subject === r.id &&
        r.title.startsWith("Fictional") &&
        r.stress === 0 &&
        r.happiness === 0 &&
        r.angle === "evaluation",
    ),
  );
  assert.throws(() => comparableReport(variation, "report-1", 0));
  seed.exposures.at(-1)!.through = "2026-01-20";
  assert.throws(() => comparableReport(seed, "report-1", 2));
});

test("Personal readings can see prior directed history only, including neither today's entry nor another person's view", () => {
  const seed = { ...fixture(), relationshipLearning: true, emotionalFeedback: true };
  const { path, observations } = enact(seed);
  const event = observations.find((o) => o.receipt.actor === "reader" && o.receipt.kind === "silence")!;
  const before = () => attributionRequest(exchangeOpening(seed, path, event, "personal"), event.receipt.id)!;
  const raw = before();
  assert.match(raw.system, /correspondent.history/);
  assert.equal(raw.input.self?.correspondent?.history, undefined);
  const old = path.steps.find((s) => s.actor === "reader" && s.day === event.receipt.day - 1)!;
  const waiting = path.steps.find((s) => s.actor === "reader" && s.viewChanges)!.viewChanges![0];
  old.viewChanges = [{ ...waiting, day: old.day, request: "prior", why: "private labels stay private" }];
  const known = before();
  assert.equal(known.input.self?.correspondent?.history?.waiting, 1);
  assert.ok(!JSON.stringify(known.input).includes("private labels"));
  const peer = path.steps.find((s) => s.actor === "partner" && s.day === old.day)!;
  peer.viewChanges = [{ ...waiting, partner: "reader", day: old.day, view: { ...waiting.view, trust: 0 } }];
  peer.stress = 100;
  const future = path.steps.find((s) => s.actor === "reader" && s.day === event.receipt.day + 1)!;
  future.viewChanges = [{ ...waiting, day: future.day, view: { ...waiting.view, waiting: 0, late: 1 } }];
  assert.deepEqual(before().input, known.input);
});

test("Sending a requested example retires the old follow-up even if the letter is lost", () => {
  for (const relationshipLearning of [false, true]) {
    const seed = { ...fixture(true), emotionalFeedback: true, relationshipLearning };
    // The second lab reply and the request for an example arrive together.
    // On the next free day the sender can supply the comparison immediately.
    seed.exposures.push(
      ...seed.exposures.map((e) => ({
        ...e,
        day: e.day + 2,
        cues: e.cues.map((c) => ({ ...c, id: "report-3", subject: "second" })),
      })),
    );
    const { path, jobs } = consequencePages("film", seed);
    const ask = jobs.find((j) => j.page.kind === "ask" && j.page.actor === "reader")!;
    const old = ask.event.receipt.request;
    const reply = path.steps.find((s) => s.dispatch?.inReplyTo === old)!;
    const next = reply.dispatch!;
    assert.equal(reply.day, ask.page.day + 1);
    assert.equal(next.recipient, "partner");
    assert.ok(path.steps.some((s) => s.inbox?.some((m) => m.inReplyTo === old)));
    const lost = enact(seed, { undelivered: next.request }).path;
    assert.ok(!lost.steps.some((s) => s.inbox?.some((m) => m.inReplyTo === old)));
    assert.deepEqual(through(lost, reply.day), through(path, reply.day));
    for (const run of [path, lost]) {
      assert.ok(!moves(run).some((s) => s.nextMove?.receipt === ask.event.receipt.id));
      assert.ok(!notices(run).some((s) => s.notices?.some((m) => m.from === "reader" && m.request === old)));
      assert.ok(moves(run).some((s) => s.nextMove?.request === next.request));
    }
    assert.deepEqual(ask.page.baseline, { day: reply.day, text: next.text });
    // Without the new evidence the original task is still open.
    const missing = enact(seed, { omit: next.request }).path;
    assert.ok(moves(missing).some((s) => s.nextMove?.receipt === ask.event.receipt.id));
  }
});

test("Private readings can disagree with the local estimate without attributing anything to the action", () => {
  const seed = { ...fixture(), emotionalFeedback: true, relationshipLearning: true, interpretSilence: true };
  seed.actors[0].rate = 20;
  const [calm, anxious] = directorReadings("film", seed).filter(
    (j) => j.page.kind === "silence" && j.page.actor === "reader",
  );
  const entry = (p: Run) => p.steps.find((s) => s.actor === "reader" && s.viewChanges)?.viewChanges?.[0];
  for (const [job, local, expected] of [
    [calm, "allow_time", 1],
    [anxious, "overlooked", 4],
  ] as const) {
    const { page, event, opening } = job;
    const req = attributionRequest(opening, event.receipt.id)!;
    assert.ok(req.schema.required.includes("impression"));
    assert.match(req.system, /overlooked/);
    const path = enact(job.seed).path;
    assert.deepEqual(entry(path)?.reading, { source: "local", impression: local, day: page.day });
    assert.equal(entry(path)?.day, page.actionDay + 3);
    assert.equal(entry(path)?.view.waitCost, expected);
    assert.equal(entry(path)?.view.trust, null);
    const hidden = enact(job.seed, { undelivered: event.receipt.request }).path;
    assert.deepEqual(entry(hidden), entry(path));
    const noReceipt = enact(job.seed, { without: event.receipt.id }).path;
    assert.equal(entry(noReceipt), undefined);
    assert.equal(entry(enact({ ...job.seed, relationshipLearning: false }).path), undefined);
    for (const [impression, cost] of [
      ["allow_time", 1],
      ["uneasy", 2],
      ["overlooked", 4],
      ["open", 0],
    ] as const) {
      const raw = { ...unclear, feeling: "", impression };
      const { lesson, path: replay, result } = replayReading("film", job.seed, page.key, raw);
      assert.equal(lesson.reason, "unclear");
      assert.ok(result.expectation);
      assert.equal(entry(replay)?.view.waitCost, cost);
      assert.deepEqual(entry(replay)?.reading, { source: "judge", impression, day: page.day });
      assert.deepEqual(
        replay.steps.filter((s) => s.actor === "partner"),
        path.steps.filter((s) => s.actor === "partner"),
      );
      assert.deepEqual(
        replay.steps.map((s) => s.stress),
        path.steps.map((s) => s.stress),
      );
    }
    for (const invalid of [undefined, "ignored me", 4, "constructor", { cost: 4 }])
      assert.throws(() => req.parse({ ...unclear, feeling: "", impression: invalid }), /silence impression/);
    assert.throws(() => req.parse({ ...unclear, feeling: "", impression: "open", cost: 6 }), /attribution/);
    assert.throws(() => req.parse({ ...unclear, impression: "open" }), /personal reading/);
  }
});

test("A prompt reply supersedes an early reading. A changed observer cannot reuse it", () => {
  const seed = {
    ...fixture(true),
    emotionalFeedback: true,
    relationshipLearning: true,
    interpretSilence: true,
  };
  const send = enact(seed).path.steps.find((s) => s.dispatch)!;
  const high = {
    ...seed,
    afterSend: { actor: send.actor, request: send.dispatch!.request, day: send.day, stress: 50 },
  };
  const anxious = {
    ...consequencePages("film", high).jobs.find(
      (j) => j.page.actor === send.actor && j.page.kind === "silence",
    )!,
    seed: high,
  };
  const { event, page } = anxious;
  const raw = { ...unclear, feeling: "", impression: "overlooked" };
  const replay = replayReading("film", anxious.seed, page.key, raw);
  const change = replay.path.steps.find((s) => s.actor === page.actor && s.viewChanges)!.viewChanges![0];
  assert.equal(change.kind, "prompt");
  assert.equal(change.reading, undefined);
  assert.equal(change.view.waitCost, undefined);
  const original = enact(anxious.seed).path;
  const item = bindWait(anxious.seed, original, event, "overlooked");
  const observed = structuredClone(original);
  observed.steps.find((s) => s.actor === page.actor && s.day === event.action.fact.day)!.labReplies![0].text =
    "Different comparison";
  const stale = bindWait(anxious.seed, observed, event, "overlooked");
  assert.throws(() => enact(anxious.seed, { judgedWaits: [stale] }), /silence context/);
  const reworded = structuredClone(anxious.seed);
  reworded.actors[0].concerns[0].commitment = "I need a reply before the deadline.";
  assert.throws(() => enact(reworded, { judgedWaits: [item] }), /silence context/);
  assert.throws(() => enact(seed, { judgedWaits: [item] }), /silence reading/);
  const changed = structuredClone(anxious.seed);
  changed.actors[0].concerns[0].title = "Revised pressure";
  assert.throws(() => enact(changed, { judgedWaits: [item] }), /silence context/);
  assert.throws(() => enact(anxious.seed, { judgedWaits: [item, item] }), /silence reading/);
  assert.throws(
    () => enact(anxious.seed, { judgedWaits: [item], without: event.receipt.id }),
    /silence reading/,
  );
});

test("Sequential replay remembers each observer's own appraisal even with zero action credit", () => {
  const seed: Seed = {
    ...fixture(),
    emotionalFeedback: true,
    relationshipLearning: true,
    interpretSilence: true,
  };
  delete seed.experience;
  seed.exposures.push(
    ...seed.exposures.map((e) => ({
      ...e,
      day: e.day + 10,
      cues: e.cues.map((c) => ({ ...c, id: "report-2", subject: "second" })),
    })),
  );
  const rows: Parameters<typeof readSequence>[1] = [];
  let walk = readSequence(seed, rows);
  let seen = 0;
  while (walk.next) {
    const { input, key, schema } = walk.next;
    let reply: unknown = unclear;
    if (schema.required.includes("impression")) {
      assert.ok(input.self?.silence);
      if (seen) {
        assert.equal(input.self?.correspondent?.history?.waiting, 1);
        assert.doesNotMatch(JSON.stringify(input), /overlooked|waitCost|private labels/);
      }
      reply = { ...unclear, feeling: "", impression: seen++ ? "allow_time" : "overlooked" };
    }
    rows.push({ key, input, reply });
    walk = readSequence(seed, rows);
  }
  assert.equal(seen, 2);
  assert.ok(walk.trace.every((l) => l.delta === 0));
  assert.deepEqual(
    walk.waits?.map((w) => [w.reading?.source, w.reading?.impression, w.view.waitCost]),
    [
      ["judge", "overlooked", 4],
      ["judge", "allow_time", 5],
    ],
  );
  assert.deepEqual(readSequence(seed, structuredClone(rows)), walk);
});

test("The reader can check in or work quietly using only their own current and recent relevant tactics", () => {
  const seed = fixture();
  const path = enact(seed).path;
  const reader = path.steps.find((s) => s.answer)!;
  const concern = reader.goal!.concern;
  const before = chooseUpdate(path, reader, concern);
  assert.equal(before.send, true);
  assert.equal(before.basis.length, 2);
  assert.deepEqual(chooseUpdate(path, reader, "unknown"), { send: false, basis: [] });
  const edited = structuredClone(path);
  for (const s of edited.steps) {
    if ((s.actor !== reader.actor || s.day > reader.day) && s.goal) {
      s.goal.tactic = "pause";
      s.stress = 100;
    }
  }
  const duplicate = structuredClone(edited.scenes[0]);
  duplicate.readings.forEach((r) => (r.observed = "pause"));
  edited.scenes.unshift(duplicate);
  assert.deepEqual(chooseUpdate(edited, reader, concern), before);
  const privateCheck: Step = { ...reader, goal: { ...reader.goal!, tactic: "verify" } };
  assert.equal(chooseUpdate(edited, privateCheck, concern).send, false);
  assert.equal(chooseUpdate(edited, { ...reader, day: reader.day + 7 }, concern).basis.length, 1);
});

test("Only an actual update reaches the sender. It can preempt silence without creating an example request or reward", () => {
  const seed = { ...fixture(), relationshipLearning: true, interpretSilence: true, emotionalFeedback: true };
  const legacy = enact(seed);
  const quiet = enact(seed, { updates: "lost" });
  const sent = enact(seed, { updates: "voluntary" });
  const reader = sent.path.steps.find((s) => s.answer)!;
  const message = sent.path.steps.find((s) => s.feedback)!;
  assert.equal(reader.answer!.kind, "hold");
  assert.equal(reader.answer!.update?.send, true);
  assert.deepEqual(reader.answer, quiet.path.steps.find((s) => s.answer)?.answer);
  checkBeforeDelivery(sent.path, quiet.path);
  const altered = structuredClone(quiet.path);
  altered.steps.find((s) => s.answer)!.answer!.update!.send = false;
  assert.throws(() => checkBeforeDelivery(sent.path, altered), /before delivery/);
  assert.deepEqual(message.feedback, [
    {
      kind: "ack",
      text: "I’m on it.",
      sent: reader.day,
      from: reader.actor,
      request: reader.answer!.request,
    },
  ]);
  assert.equal(message.day, reader.day + 1);
  assert.equal(message.actor, reader.answer!.sender);
  assert.equal(message.viewChanges?.[0].kind, "ack");
  assert.deepEqual(message.viewChanges?.[0].view, {
    trust: null,
    respect: null,
    waiting: 0,
    late: 0,
    prompt: 0,
    pressure: 0,
  });
  assert.ok(sent.path.steps.every((s) => !s.silence && !s.nextMove));
  assert.deepEqual(
    sent.observations.map((o) => o.receipt.kind),
    ["checked"],
  );
  assert.deepEqual(sent.applied, []);
  assert.ok(quiet.path.steps.some((s) => s.silence));
  assert.ok(quiet.path.steps.every((s) => !s.feedback));
  for (const s of quiet.path.steps) if (s.answer) delete s.answer.update;
  assert.deepEqual(quiet.path, legacy.path);
});

test("An acknowledgment leaves an earlier reaction intact and relieves only the strain of waiting", () => {
  const seed = { ...fixture(), relationshipLearning: true, interpretSilence: true, emotionalFeedback: true };
  const sent = enact(seed).path.steps.find((s) => s.dispatch)!;
  const high = {
    ...seed,
    afterSend: { actor: sent.actor, request: sent.dispatch!.request, day: sent.day, stress: 50 },
  };
  const live = enact(high, { updates: "voluntary" }).path;
  const lost = enact(high, { updates: "lost" }).path;
  const reply = live.steps.find((s) => s.feedback)!;
  assert.deepEqual(through(live, reply.day - 1), through(lost, reply.day - 1));
  const alert = live.steps.find((s) => s.silence)!;
  assert.equal(alert.day, sent.day + 1);
  assert.equal(reply.relief?.drop, alert.silence?.rise);
  assert.equal(reply.stress, 50);
  assert.equal(reply.viewChanges?.[0].kind, "ack");
  assert.ok(live.steps.some((s) => s.nextMove?.recipient && s.day < reply.day));
  assert.ok(live.steps.some((s) => s.notices && s.day === reply.day));
  assert.ok(live.steps.every((s) => !s.viewChanges?.some((c) => c.kind === "waiting")));
  assert.ok(lost.steps.some((s) => s.viewChanges?.some((c) => c.kind === "waiting")));
});

test("Trial trust is a one-way copy, without respect or a rewrite of existing views", () => {
  const seed = fixture();
  seed.actors.push({ ...structuredClone(seed.actors[1]), id: "third" });
  const setup = {
    sender: 0,
    contacts: [
      { person: 1, trust: 81, habit: "check_first" as const },
      { person: 2, trust: 66, habit: "update_early" as const },
    ],
  };
  const { rated, habits } = communicationOpening(seed, "reader", setup);
  assert.deepEqual(rated.actors[0].views, [
    { partner: "partner", trust: 81 },
    { partner: "third", trust: 66 },
  ]);
  assert.deepEqual(rated.actors.slice(1), seed.actors.slice(1));
  assert.equal(habits.get("third"), "update_early");
  assert.deepEqual(seed.actors[0].views, []);
  assert.throws(() => communicationOpening(rated, "reader", setup));
  assert.throws(() => communicationOpening(seed, "third", setup));
  for (const bad of [
    { person: 0 },
    { person: 1 },
    { person: 3 },
    { trust: -1 },
    { trust: 101 },
    { trust: 0.5 },
  ]) {
    const edited = structuredClone(setup);
    Object.assign(edited.contacts[1], bad);
    assert.throws(() => communicationOpening(seed, "reader", edited));
  }
});

test("A communication study preserves the decision to help and never sends its private trace", () => {
  const seed = { ...fixture(), relationshipLearning: true, emotionalFeedback: true, interpretSilence: true };
  const original = enact(seed).path;
  const reader = original.steps.find((s) => s.answer)!;
  const request = reader.answer!.request;
  const unknown = enact(seed, { updates: { habits: new Map(), applyPressure: true } });
  assert.deepEqual(unknown.path, original);
  const updates = { habits: new Map([[reader.actor, "update_early" as const]]), applyPressure: true };
  const normal = enact(seed, { updates }).path;
  const lost = enact(seed, { updates: { ...updates, lostRequest: request } }).path;
  const answer = normal.steps.find((s) => s.answer)!.answer!;
  assert.ok(answer.update?.communication);
  assert.equal(answer.kind, "hold");
  assert.deepEqual(answer, lost.steps.find((s) => s.answer)?.answer);
  assert.equal(
    communicationHistory(original, reader.actor, request),
    communicationHistory(lost, reader.actor, request),
  );
  assert.equal(
    communicationHistory(original, reader.actor, request, reader.day),
    communicationHistory(normal, reader.actor, request, reader.day),
  );
  assert.equal(
    normal.steps.some((s) => s.feedback),
    answer.update.send,
  );
  assert.ok(!lost.steps.some((s) => s.feedback));
  const other = structuredClone(lost);
  other.steps.find((s) => s.answer)!.answer!.text = "Changed decision";
  assert.notEqual(
    communicationHistory(lost, reader.actor, request),
    communicationHistory(other, reader.actor, request),
  );
  for (const s of normal.steps.filter((s) => s.actor !== reader.actor)) {
    assert.doesNotMatch(JSON.stringify(s), /update_early|baseSlots|demandDay/);
  }
});

test("A sender may address their own earlier demand without learning its reception", () => {
  const seed = { ...fixture(), emotionalFeedback: true, relationshipLearning: true, interpretSilence: true };
  seed.actors[0].rate = 20;
  seed.experience!.policies[0].prior = { verify: 0.25, confront: 0.15, wait: 0 };
  seed.exposures.push(...seed.exposures.map(e => ({
    ...e, day: e.day + 10, cues: e.cues.map(c => ({ ...c, id: "report-2", subject: "second" })),
  })));
  const first = enact(seed).path.steps.find(s => s.dispatch)!;
  const afterSend = { actor: first.actor, day: first.day, request: first.dispatch!.request, stress: 59 };
  const priority = { actor: first.actor, day: 1, source: "private-priority", serves: "candor" as const, weight: 100 };
  const simulate = (changes: Partial<DemandStudy> = {}) => {
    const response: DemandStudy = {
      personal: true, repair: true, fade: true,
      repairRule: "repair-v1",
      graded: new GradedSample(0, "partner", first.actor, "second", "third"),
      apologyPriorities: [priority],
      ...changes,
    };
    return enact({ ...seed, afterSend }, {
      updates: { habits: new Map(), applyPressure: true, response },
    });
  };
  const run = (changes: Partial<DemandStudy> = {}) => simulate(changes).path;
  const { path: original, apologies } = simulate();
  const [demand, followUp] = moves(original);
  assert.equal(apologies?.length, 1);
  const attempt = apologies![0];
  assert.equal(attempt.actor, first.actor);
  assert.equal(attempt.source, priority.source);
  assert.equal(attempt.alert, alertness(seed.actors[0], followUp.silence?.before ?? followUp.stress, followUp.happiness));
  assert.equal(attempt.apologize, true);
  assert.equal(simulate({ apologyPriorities: undefined }).apologies, undefined);
  assert.doesNotMatch(JSON.stringify(original), /private-priority/);
  assert.deepEqual(simulate({ repair: false }).apologies, apologies);
  for (const omit of ["letter", "apology"] as const)
    assert.deepEqual(simulate({ followUpControl: { omit, actor: first.actor, request: followUp.nextMove!.request } }).apologies, apologies);
  const letter = notices(original)[1].notices![0];
  assert.equal(letter.gentle, true);
  assert.deepEqual(letter.apologyFor, { request: first.dispatch!.request, sent: demand.day });
  assert.match(letter.text, /apologizes/);
  assert.doesNotMatch(JSON.stringify(letter), /private-priority|verify|stress|leaning|draw|accepted|candor/);
  assert.deepEqual(moves(run({ repair: false })), moves(original));
  const plain = run({ followUpControl: { omit: "apology", actor: first.actor, request: letter.request } });
  assert.deepEqual(through(plain, followUp.day), through(original, followUp.day));
  const question = notices(plain)[1].notices![0];
  assert.equal(question.apologyFor, undefined);
  assert.equal(question.gentle, true);
  assert.ok(letter.text.endsWith(question.text));
  assert.deepEqual(notices(plain), notices(run({ apologyPriorities: undefined })));
  const lost = run({ followUpControl: { omit: "letter", actor: first.actor, request: letter.request } });
  assert.deepEqual(through(lost, followUp.day), through(original, followUp.day));
  assert.equal(notices(lost).length, 1);
  assert.equal(lost.steps.some(s => s.receptions?.some(r => r.kind === "apology")), false);
  // Losing the first demand does not tell the sender it was lost.
  const unseen = run({ followUpControl: { omit: "letter", actor: first.actor, request: first.dispatch!.request } });
  assert.deepEqual(notices(unseen)[0].notices![0], letter);
  assert.ok(unseen.steps.every(s => !s.receptions));
  for (const apologyPriorities of [
    undefined, [], [{ ...priority, day: followUp.day }], [{ ...priority, actor: "partner" }],
    [{ ...priority, weight: 1 }],
  ]) {
    const ordinary = run({ apologyPriorities });
    const message = notices(ordinary)[1].notices![0];
    assert.equal(message.request, letter.request);
    assert.equal(message.gentle, true);
    assert.equal(message.apologyFor, undefined);
    assert.doesNotMatch(message.text, /apologizes/);
  }
});
