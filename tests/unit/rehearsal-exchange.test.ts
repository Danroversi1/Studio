import assert from "node:assert/strict";
import test from "node:test";
import { storyChoices } from "../../lib/rehearsal/choices";
import { prepareConsequences, replayConsequences } from "../../lib/rehearsal/consequence-trial";
import { replayExchange } from "../../lib/rehearsal/exchange-trial";
import { prepareObservations, replayObservations } from "../../lib/rehearsal/observation-trial";
import type { Values } from "../../lib/rehearsal/learning";
import type { Plan } from "../../lib/rehearsal/sensitivity";
import { run } from "../../lib/rehearsal/engine";
import { followRetests } from "../../lib/rehearsal/exchange";
import type { Actor, Exposure, Run, Seed } from "../../lib/rehearsal/types";

function fixture(day = 2): Seed {
  const date = "2026-01-01";
  const person = (id: string): Actor => ({
    id,
    name: id,
    role: "supporting",
    stress: 0,
    happiness: 0,
    restStress: 0,
    restHappiness: 0,
    rate: 0,
    threshold: 60,
    scored: false,
    views: [],
    concerns: [
      {
        id,
        title: "Unpublished aim " + id,
        test: "An independent review confirms the result.",
        kind: "Fear",
        intensity: 60,
        fade: 0,
      },
    ],
  });
  const reader = person("reader"),
    partner = person("partner");
  partner.concerns.push({ ...partner.concerns[0], id: "deadline", kind: "Aspiration", intensity: 65 });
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
    actors: [reader, partner],
    day: 1,
    today: "2026-01-30",
    anchor: date,
    regions: [],
    exposures: [report("reader", day), report("partner", day - 1)],
  };
}

const days = (r: Run, id: string) => r.steps.filter((s) => s.actor === id);
const deliveries = (r: Run) => r.steps.filter((s) => s.inbox?.length);
const moves = (r: Run) => r.steps.filter((s) => s.dispatch);
const kinds = (r: Run) => moves(r).map((s) => s.dispatch!.kind);
const receipts = (r: Run) => r.steps.filter((s) => s.labReplies?.length);
const when = (steps: Run["steps"]) => steps.map((s) => s.day);
const who = (steps: Run["steps"]) => steps.map((s) => s.actor);

test("The lab answers one person. A later message changes the other person's agenda on receipt only", () => {
  const seed = fixture(),
    before = structuredClone(seed),
    original = run(seed);
  const result = followRetests(seed);
  assert.deepEqual(seed, before);
  assert.deepEqual(
    followRetests({ ...seed, actors: [...seed.actors].reverse(), exposures: [...seed.exposures].reverse() }),
    result,
  );
  assert.deepEqual(when(receipts(result)), [6]);
  assert.deepEqual(who(receipts(result)), ["reader"]);
  const request = receipts(result)[0].labReplies![0].request;
  assert.deepEqual(
    moves(result).map((s) => [s.actor, s.day, s.dispatch?.kind, s.dispatch?.recipient]),
    [["reader", 7, "share", "partner"]],
  );
  assert.deepEqual(when(deliveries(result)), [8]);
  assert.deepEqual(who(deliveries(result)), ["partner"]);
  const [arrival] = deliveries(result);
  assert.equal(arrival.inbox?.length, 1);
  const [note] = arrival.inbox!;
  assert.deepEqual([note.request, note.sender, note.sent], [request, "reader", 7]);
  assert.doesNotMatch(note.text, /Unpublished aim|independent review/i);
  const { shortlist, more } = storyChoices(result, seed.actors);
  assert.ok(
    [...shortlist, ...more].some(
      (m) => m.day === 8 && m.actor === "partner" && m.question === note.question && !m.scene,
    ),
  );
  assert.equal(days(original, "partner")[7].goal?.concern, "deadline");
  assert.equal(arrival.goal?.concern, "partner");
  assert.deepEqual(days(result, "partner").slice(0, 7), days(original, "partner").slice(0, 7));
  assert.deepEqual(
    result.steps.map((s) => [s.stress, s.happiness]),
    original.steps.map((s) => [s.stress, s.happiness]),
  );
});

function preferences(seed: Seed, reader: Values, partner: Values = { wait: 1 }): Seed {
  const situation = "test";
  return {
    ...seed,
    experience: {
      subject: "report-1",
      situation,
      seed: "paired",
      policies: [
        { actor: "reader", situation, prior: reader },
        { actor: "partner", situation, prior: partner },
      ],
      trace: [],
    },
  };
}
test("Missing answers, waiting and deliberate withholding leave the partner's record alone", () => {
  const seed = fixture(),
    base = run(seed);
  const [move] = moves(followRetests(seed));
  const omitted = followRetests(seed, undefined, false, { omit: move.dispatch!.request });
  assert.deepEqual(omitted, base);
  for (const [action, kind] of [
    ["conceal", "withhold"],
    ["wait", "wait"],
    ["confront", "challenge"],
  ] as const) {
    const r = followRetests(
      preferences(seed, { [action]: 1, verify: 0.2, conceal: action === "conceal" ? 1 : 0 }),
    );
    assert.deepEqual(kinds(r), [kind]);
    if (action === "confront") assert.deepEqual(when(deliveries(r)), [8]);
    else {
      assert.deepEqual(deliveries(r), []);
      assert.deepEqual(days(r, "partner"), days(base, "partner"));
      assert.deepEqual(r.scenes, base.scenes);
    }
  }
});

test("A bystander who heard the request without the report gets no copy", () => {
  const seed = fixture(),
    [reader] = seed.actors;
  seed.actors.push({
    ...reader,
    id: "extra",
    name: "extra",
    views: [],
    concerns: [{ ...reader.concerns[0], id: "extra", kind: "Aspiration" }],
  });
  reader.views.push({ partner: "extra", trust: 75 });
  const r = followRetests(seed);
  assert.ok(
    r.scenes.some(
      (s) =>
        s.day === 2 &&
        s.readings.some((x) => x.observer === "extra" && x.target === "reader" && x.observed === "verify"),
    ),
  );
  assert.deepEqual(who(deliveries(r)), ["partner"]);
  assert.deepEqual(days(r, "extra"), days(run(seed), "extra"));
});

test("A shared title, a different edition and even a later encounter with the right one grant no route", () => {
  const seed = fixture(),
    [reader] = seed.actors;
  reader.views.push({ partner: "partner", trust: 75 });
  const [own, other] = seed.exposures;
  other.cues[0].id = "other-version";
  seed.exposures.push({ ...other, day: 12, cues: [{ ...own.cues[0], concern: "partner" }] });
  const r = followRetests(preferences(seed, { confront: 1, verify: 0.2 }));
  assert.ok(r.scenes.some((s) => s.day === 2));
  assert.deepEqual(kinds(r), ["audit"]);
  assert.deepEqual(deliveries(r), []);
});

test("Verification stays private without a clear need, one trusted contact and a usable pair", () => {
  for (const setup of [
    "Check the run against the original prompt.",
    "Do not request an independent review.",
    "Test outside work hours.",
    "Establish this is independent of timing.",
    "An independent review is unnecessary.",
    "Keep the finding private until an independent review.",
    "An independent review is required before sharing.",
    "low trust",
    "unusable",
  ]) {
    const seed = fixture(),
      [reader, partner] = seed.actors;
    if (setup === "low trust") reader.views.push({ partner: "partner", trust: 40 });
    else if (setup === "unusable") {
      for (const e of seed.exposures) e.cues[0].id = "edition";
    } else reader.concerns[0].test = setup;
    const r = followRetests(preferences(seed, { verify: 1 }));
    assert.deepEqual(kinds(r), ["audit"], setup);
    assert.deepEqual(deliveries(r), [], setup);
  }
});

test("A competing report defers the action. An expired concern cannot act", () => {
  const seed = fixture(),
    [own] = seed.exposures;
  seed.exposures.push({
    ...own,
    day: 7,
    cues: [{ ...own.cues[0], id: "routine", subject: "ordinary", angle: undefined }],
  });
  const deferred = followRetests(seed);
  assert.deepEqual(when(moves(deferred)), [8]);
  assert.deepEqual(when(deliveries(deferred)), [9]);
  const expired = fixture();
  expired.actors[0].concerns[0].fade = 15;
  const r = followRetests(expired);
  assert.ok(r.steps.some((s) => s.labReplies?.length));
  assert.deepEqual(moves(r), []);
  assert.deepEqual(deliveries(r), []);
});

test("A last-day dispatch cannot reach anyone before the rehearsal ends", () => {
  for (const day of [25, 26, 27, 30]) {
    const r = followRetests(fixture(day));
    assert.deepEqual(when(receipts(r)), day <= 26 ? [day + 4] : []);
    assert.deepEqual(when(moves(r)), day === 25 ? [30] : []);
    assert.deepEqual(deliveries(r), []);
  }
});

// A synthetic near-tie. The aim here is to exercise both branches of the
// mechanism, never to estimate how frequently a new preference wins.
function pairTrial() {
  const seed = fixture();
  const [reader, partner] = seed.actors;
  seed.actors.push({ ...partner, id: "peer", name: "peer" });
  seed.exposures.push({ ...seed.exposures[1], actor: "peer" });
  const context = { actor: reader.id, situation: "test" };
  const plan: Plan = {
    firstDay: 1,
    actors: [reader.id, partner.id],
    opening: {
      seed: "paired",
      policies: [
        { ...context, prior: { verify: 0.25, conceal: 0.24, wait: 0 } },
        { ...context, actor: partner.id, prior: { wait: 0 } },
      ],
      probes: [
        { ...context, id: "initial", day: 2, fact: "notice", recipient: partner.id },
        { ...context, id: "peer", actor: partner.id, day: 2 },
      ],
      decisions: [
        {
          ...context,
          id: "test",
          day: 2,
          fact: "notice",
          action: "verify",
          aims: [{ id: "aim", weight: 1 }],
        },
      ],
      observations: [
        { id: "notice", actor: reader.id, day: 2, outcome: "report-1", text: "I saw a report." },
      ],
      witnesses: [{ actor: reader.id, day: 2, decision: "test" }],
      aims: [{ actor: reader.id, id: "aim", day: 1, wording: "Keep our source safe." }],
    },
  };
  const prepared = prepareConsequences(seed, plan),
    [q] = prepared.questions;
  const replies = [
    {
      ...q,
      reply: {
        choice: 1,
        basis: "observed",
        quote: q.input.observation,
        confidence: "plausible",
        effects: ["cost"],
        belief: "I think my check put the source at risk.",
      },
    },
  ];
  const result = replayConsequences(prepared, replies);
  return { seed, plan, prepared, replies, result };
}
test("A learned change can suppress a real dispatch, its next-day arrival and the reader's scene", () => {
  const input = pairTrial();
  const c = replayExchange(input);
  assert.equal(c.changedByLesson, true);
  assert.equal(c.changedByLearning, true);
  assert.equal(c.on.steps[1].dispatch?.kind, "withhold");
  assert.equal(c.off.steps[1].dispatch?.kind, "share");
  assert.equal(c.off.behaviorHash, c.noLesson.behaviorHash);
  assert.ok(!c.on.steps.some((s) => s.actor === "partner" || s.inbox));
  const recipient = c.off.steps[1].dispatch!.recipient;
  assert.ok(recipient === "peer" || recipient === "partner");
  const arrival = c.off.steps.find((s) => s.inbox);
  assert.equal(arrival?.actor, recipient);
  assert.equal(arrival?.day, 8);
  assert.equal(c.off.steps.filter((s) => s.inbox).length, 1);
  assert.ok(!c.noReceipt.steps.length);
  assert.deepEqual(replayExchange(JSON.parse(JSON.stringify(input))), c);
});
test("A prepared pairing cannot be swapped, hand-edited or given a substituted response after review", () => {
  for (const edit of ["recipient", "opening", "seed", "reply", "choice"]) {
    const r = pairTrial();
    if (edit === "recipient") r.plan.opening.probes[0].recipient = "peer";
    if (edit === "seed") r.seed.today = "2026-01-29";
    if (edit === "reply") r.replies[0].reply.effects = ["gain"];
    if (edit === "choice") r.result.choices.at(-1)!.on = "wait";
    if (edit === "opening") r.prepared.audit.plan.opening.seed = "other";
    assert.throws(() => replayExchange(r), /Different/);
  }
});

test("A contact named in a prior probe gets no override when another contact ranks higher", () => {
  const { seed, plan } = pairTrial();
  seed.actors[0].views = [
    { partner: "peer", trust: 87, respect: 84 },
    { partner: "partner", trust: 62, respect: 69 },
  ];
  assert.equal(plan.opening.probes[0].recipient, "partner");
  const path = followRetests(seed);
  assert.deepEqual(who(deliveries(path)), ["peer"]);
  assert.equal(moves(path)[0].dispatch!.recipient, "peer");
  assert.deepEqual(followRetests({ ...seed, actors: [...seed.actors].reverse() }), path);
});

test("A direct answer can break a tie in the ordinary rehearsal without an imported profile or action override", () => {
  const seed = fixture(),
    [reader, partner] = seed.actors;
  reader.concerns[0].kind = "Aspiration";
  reader.views.push({ partner: "observer", trust: 70 });
  seed.actors.push({
    ...partner,
    id: "observer",
    name: "observer",
    concerns: [{ ...partner.concerns[0], id: "aux", title: "Work" }],
  });
  for (const e of seed.exposures) e.cues[0].id = "test0";
  const on = followRetests(seed),
    off = followRetests(seed, undefined, false, { learning: false });
  const send = (r: Run) => moves(r).find((s) => s.actor === "reader")!;
  assert.equal(send(on).dispatch!.kind, "share");
  assert.equal(send(off).dispatch!.kind, "challenge");
  assert.equal(send(on).day, send(off).day);
  assert.deepEqual(receipts(on), receipts(off));
  assert.match(send(on).dispatch!.why, /feedback/);
  assert.deepEqual(followRetests(seed), on);
});

test("The recipient chooses independently after delivery. Only an expressed question travels back", () => {
  for (const [prior, kind] of [
    [{ verify: 1 }, "hold"],
    [{ confront: 1 }, "ask"],
    [{ wait: 1 }, "continue"],
  ] as const) {
    const seed = preferences(fixture(), { verify: 1 }, prior);
    seed.experience!.seed = "test"; // Both draws above the exploration cutoff.
    const path = followRetests(seed);
    const reader = days(path, "partner");
    assert.deepEqual(when(reader.filter((s) => s.answer)), [9]);
    assert.equal(reader[8].answer!.kind, kind);
    assert.deepEqual(when(path.steps.filter((s) => s.feedback)), kind === "ask" ? [10] : []);
    if (kind === "ask") {
      const got = days(path, "reader")[9].feedback![0];
      assert.equal(got.from, "partner");
      assert.equal(got.sent, 9);
      assert.doesNotMatch(got.text, /aim|frozen|feedback|preference|[0-9]/);
    }
    const control = followRetests(seed, undefined, false, { undelivered: moves(path)[0].dispatch!.request });
    assert.deepEqual(moves(control), moves(path));
    assert.ok(!control.steps.some((s) => s.inbox || s.answer || s.feedback));
    assert.deepEqual(days(control, "partner"), days(run(seed), "partner"));
  }
});
test("Kept screening choices supersede the draft, remain private and never open a route on their own", () => {
  const seed = fixture(),
    concern = seed.actors[0].concerns[0];
  concern.test = "Check the internal logs before release.";
  assert.deepEqual(kinds(followRetests(seed)), ["audit"]);
  concern.sharing = { outside: true, shareable: "yes" };
  const shared = followRetests(seed);
  assert.deepEqual(kinds(shared), ["share"]);
  assert.doesNotMatch(
    JSON.stringify(deliveries(shared)[0].inbox),
    /director|logs|trust|ratings|feedback|preference/i,
  );
  for (const shareable of ["conditional", "no"] as const) {
    concern.sharing.shareable = shareable;
    assert.deepEqual(kinds(followRetests(seed)), ["audit"]);
    assert.deepEqual(deliveries(followRetests(seed)), []);
  }
});

test("Exploration has a reproducible draw and cannot bypass disclosure constraints", () => {
  const seed = preferences(fixture(), { verify: 1 }, { verify: 1 });
  const on = followRetests(seed);
  const off = followRetests(seed, undefined, false, { learning: false });
  const answer = on.steps.find((s) => s.answer)!.answer!;
  assert.equal(answer.kind, "continue");
  assert.match(answer.why, /exploration/);
  assert.deepEqual(off.steps.find((s) => s.answer)?.answer, answer);
  seed.actors[0].concerns[0].sharing = { shareable: "no", outside: true };
  assert.ok(!followRetests(seed).steps.some((s) => s.inbox || s.feedback));
});
test("Only an exact actor, situation, receipt and day can activate a reviewed lesson", () => {
  const input = pairTrial();
  const seed = preferences(input.seed, { verify: 0.25, conceal: 0.24 }, { wait: 1 });
  const lesson = input.result.trace.find((l) => l.delta)!;
  seed.experience!.trace = [lesson];
  assert.deepEqual(kinds(followRetests(seed)), ["withhold"]);
  assert.deepEqual(kinds(followRetests(seed, undefined, false, { learning: false })), ["share"]);
  for (const mismatch of [
    { actor: "partner" },
    { day: 7 },
    { day: 27 },
    { observation: "missing" },
    { situation: "other" },
  ]) {
    seed.experience!.trace = [{ ...lesson, ...mismatch }];
    assert.deepEqual(kinds(followRetests(seed)), ["share"]);
  }
});

test("Removing the reply lesson preserves earlier reviewed learning and rejects concurrent updates", () => {
  for (const day of [3, 6]) {
    const { seed, plan, replies: original } = pairTrial();
    plan.opening.observations.push({
      id: "separate",
      actor: "reader",
      day,
      outcome: "separate",
      text: "My original request exposed a name.",
    });
    const prepared = prepareConsequences(seed, plan);
    const replies = prepared.questions.map((q) => ({
      ...q,
      reply: { ...original[0].reply, quote: q.input.observation },
    }));
    const result = replayConsequences(prepared, replies);
    const check = () => replayExchange({ seed, plan, prepared, replies, result });
    if (day === 6) {
      assert.throws(check, /Concurrent learning/);
      continue;
    }
    const c = check();
    assert.equal(c.noLesson.steps[1].dispatch?.kind, "withhold");
    assert.match(c.noLesson.steps[1].dispatch!.why, /Day 3/);
    assert.equal(c.off.steps[1].dispatch?.kind, "share");
    assert.equal(c.changedByLesson, false);
    assert.equal(c.changedByLearning, true);
  }
});

test("Private observations replay exactly and reject stale controls or another observer's question", () => {
  const trial = pairTrial();
  trial.replies[0].reply.effects = ["gain"];
  trial.result = replayConsequences(trial.prepared, trial.replies);
  const parent = { ...trial, comparison: replayExchange(trial) };
  const preflight = prepareObservations(parent);
  const readings = preflight.questions.map(({ key, input }) => ({
    key,
    input,
    reply: { choice: 0, basis: "unclear", confidence: "unclear", quote: "", belief: "", effects: [] },
  }));
  assert.ok(readings.length > 0);
  const result = replayObservations(parent, preflight, readings);
  assert.equal(
    result.comparisons.every((c) => !c.changedByReading),
    true,
  );
  assert.ok(result.comparisons.some((c) => c.changedByReceipt));
  assert.deepEqual(replayObservations(JSON.parse(JSON.stringify(parent)), preflight, readings), result);
  assert.throws(() => replayObservations(parent, preflight, []), /Incomplete/);
  assert.throws(
    () => replayObservations(parent, preflight, [{ ...readings[0], input: {} }, ...readings.slice(1)]),
    /Different personal/,
  );
  const different = structuredClone(preflight);
  different.off.pathHash = "changed";
  assert.throws(() => replayObservations(parent, different, readings), /Different preflight/);
  parent.comparison.actor = "other";
  assert.throws(() => prepareObservations(parent), /Different parent/);
});
