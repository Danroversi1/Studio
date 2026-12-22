import test from "node:test";
import assert from "node:assert/strict";
import { prepareConsequences, replayConsequences } from "../../lib/rehearsal/consequence-trial";
import { run } from "../../lib/rehearsal/engine";
import { rehearsalRetests } from "../../lib/rehearsal/retest-schedule";
import type { Plan } from "../../lib/rehearsal/sensitivity";
import type { Actor, Seed } from "../../lib/rehearsal/types";

function fixture(day = 1) {
  const date = "2026-01-01";
  const person = (id: string): Actor => ({
    id,
    name: id,
    role: "supporting",
    stress: 0,
    happiness: 5,
    restStress: 0,
    restHappiness: 5,
    rate: 10,
    threshold: 60,
    scored: false,
    views: [],
    concerns: [
      {
        id,
        title: "Check measurements",
        test: "Compare runs",
        kind: id === "reader" ? "Fear" : "Aspiration",
        intensity: 60,
        fade: 0,
      },
    ],
  });
  const seed: Seed = {
    day: 1,
    today: "2026-01-30",
    anchor: date,
    regions: [],
    actors: [person("reader"), person("partner")],
    exposures: [
      {
        actor: "reader",
        day,
        through: date,
        coverage: true,
        cues: [
          {
            type: "Report",
            id: "edition",
            subject: "topic",
            title: "Monitoring",
            reason: "lead",
            date,
            concern: "reader",
            effect: "uncertain",
            stress: 0,
            happiness: 0,
            angle: "evaluation",
          },
        ],
        surveys: [],
      },
    ],
  };
  seed.actors[0].views.push({ partner: "partner", trust: 75 });
  const context = { actor: "reader", situation: "test" };
  const plan: Plan = {
    firstDay: 1,
    actors: ["reader"],
    opening: {
      seed: "fixed",
      policies: [{ ...context, prior: { verify: 0.2, wait: 0.19, confront: 0.8, conceal: -0.1 } }],
      aims: [{ actor: "reader", day: 1, id: "goal", wording: "Make the result reproducible." }],
      decisions: [
        { ...context, day, action: "verify", id: "act", aims: [{ id: "goal", weight: 60 }], fact: "fact" },
      ],
      witnesses: [{ actor: "reader", decision: "act", day }],
      observations: [{ actor: "reader", id: "fact", day, outcome: "edition", text: "I saw the report." }],
      probes: [{ ...context, day, id: "original", fact: "fact" }],
    },
  };
  return { seed, plan };
}
const unclear = { choice: 0, basis: "unclear", confidence: "unclear", belief: "", quote: "", effects: [] };

test("A same-day witnessed request creates one test even in multiple scenes. Unspoken plans stay private", () => {
  const { seed } = fixture();
  const result = run(seed);
  assert.equal(rehearsalRetests(seed, result).length, 1);
  result.scenes.push(...result.scenes);
  assert.equal(rehearsalRetests(seed, result)[0].requests.length, 1);
  assert.deepEqual(rehearsalRetests(seed, { ...result, scenes: [] }), []);
  for (const s of result.scenes)
    for (const r of s.readings) if (r.target === "reader") r.observed = "consult";
  assert.deepEqual(rehearsalRetests(seed, result), []);
});

test("A market, generic report, future source, wrong concern, or somebody else's report cannot open a test", () => {
  for (const edit of ["market", "normal", "future", "missing", "concern", "other"]) {
    const { seed } = fixture();
    const result = run(seed),
      exposure = seed.exposures[0],
      cue = exposure.cues[0];
    if (edit === "market") cue.type = "Market";
    if (edit === "normal") delete cue.angle;
    if (edit === "future") cue.date = "2026-01-02";
    if (edit === "missing") seed.exposures = [];
    if (edit === "concern") result.steps.find((s) => s.cue)!.goal!.concern = "else";
    if (edit === "other") exposure.actor = "partner";
    assert.deepEqual(rehearsalRetests(seed, result), [], edit);
  }
});

test("A bare probe, wrong personal source or missing witness cannot supply a learning receipt", () => {
  for (const edit of ["probe", "other", "source", "duplicate", "witness", "actor", "day"]) {
    const { seed, plan } = fixture(),
      o = plan.opening;
    if (edit === "probe") {
      o.decisions = [];
      o.witnesses = [];
    }
    if (edit === "other") o.observations[0].actor = "partner";
    if (edit === "source") o.observations[0].outcome = "revised";
    if (edit === "duplicate")
      o.observations.push({ ...o.observations[0], id: "copy", outcome: "blind-retest-v1:edition" });
    if (edit === "witness") o.witnesses = [];
    if (edit === "actor") seed.actors.shift();
    if (edit === "day") seed.day++;
    assert.throws(() => prepareConsequences(seed, plan), /Unmatched|Different rehearsal/, edit);
  }
});

test("Only the addressee can interpret the reply. Partner state and policy weights cannot change it", () => {
  const { seed, plan } = fixture();
  const before = structuredClone({ seed, plan });
  const a = prepareConsequences(seed, plan);
  assert.deepEqual({ seed, plan }, before);
  assert.equal(a.questions.length, 1);
  const d = a.audit.cases[0].deliveries[0];
  assert.equal(d.actor, "reader");
  assert.deepEqual(a.questions[0].input, {
    day: d.day,
    observation: d.text,
    candidates: [
      {
        choice: 1,
        day: 1,
        action: "verify",
        fact: "I saw the report.",
        goals: ["Make the result reproducible."],
      },
    ],
  });
  seed.actors[1].concerns[0].title = "Secret objective";
  plan.opening.seed = "different policy draw";
  plan.opening.decisions[0].aims[0].weight = 5;
  const b = prepareConsequences(seed, plan);
  assert.deepEqual(a.audit.cases, b.audit.cases);
  assert.deepEqual(a.questions, b.questions);
  assert.notEqual(a.fingerprint, b.fingerprint);
});

test("A private lesson can change a synthetic next move. Removing it restores the choice and keeps the draw", () => {
  const { seed, plan } = fixture();
  const prepared = prepareConsequences(seed, plan),
    [q] = prepared.questions;
  const replies = [
    {
      ...q,
      reply: {
        choice: 1,
        basis: "observed",
        confidence: "strong",
        quote: q.input.observation,
        belief: "I think my check cost us time.",
        effects: ["cost"],
      },
    },
  ];
  const result = replayConsequences(prepared, replies);
  const [original, next] = result.choices;
  assert.equal(original.on, original.off);
  assert.equal(next.day, q.input.day + 1);
  assert.equal(next.recipient, undefined);
  assert.equal(next.before.confront, undefined);
  assert.deepEqual(result.controls[0].choices, [
    { id: next.id, off: "verify", on: "wait", withoutLesson: "verify", withoutReceipt: "verify" },
  ]);
  const quiet = replayConsequences(prepared, [{ ...q, reply: unclear }]);
  assert.equal(quiet.choices[1].draw, next.draw);
  assert.equal(quiet.choices[1].on, next.off);
  assert.equal(quiet.trace[0].delta, 0);
  assert.deepEqual(replayConsequences(JSON.parse(JSON.stringify(prepared)), replies), result);
});

test("The delivery day stays unchanged and an existing next-day contact is reused", () => {
  const { seed, plan } = fixture();
  const day = prepareConsequences(seed, plan).questions[0].input.day;
  const probe = plan.opening.probes[0];
  plan.opening.probes.push(
    { ...probe, id: "then", day },
    { ...probe, id: "later", recipient: "partner", day: day + 1 },
  );
  const report = prepareConsequences(seed, plan);
  assert.equal(report.audit.links[0].probe, "later");
  assert.deepEqual(report.audit.plan.opening.probes, plan.opening.probes);
  const result = replayConsequences(report, [
    {
      ...report.questions[0],
      reply: {
        choice: 1,
        quote: report.questions[0].input.observation,
        basis: "observed",
        belief: "I think it helped.",
        confidence: "tentative",
        effects: ["gain"],
      },
    },
  ]);
  assert.deepEqual(result.choices[1].lessons, []);
  assert.equal(result.choices[2].lessons.length, 1);
});

test("Replay rejects stale schedules, altered questions, missing replies and an answer from a different context", () => {
  const { seed, plan } = fixture();
  const a = prepareConsequences(seed, plan),
    reply = { ...a.questions[0], reply: unclear };
  assert.throws(() => replayConsequences(a, []), /Incomplete/);
  assert.throws(() => replayConsequences(a, [reply, reply]), /Incomplete/);
  assert.throws(() => replayConsequences(a, [{ ...reply, input: {} }]), /Different observer/);
  const edited = structuredClone(a);
  edited.audit.plan.opening.seed = "other";
  assert.throws(() => replayConsequences(edited, [reply]), /changed/);
  a.questions[0].input.day++;
  assert.throws(() => replayConsequences(a, [reply]), /changed/);
});

test("A final-day receipt gets no next-day choice. A later reply never enters the observer's record", () => {
  for (const day of [26, 27, 30]) {
    const { seed, plan } = fixture(day);
    const [e] = seed.exposures;
    seed.exposures.push({
      ...e,
      actor: "partner",
      cues: [{ ...e.cues[0], effect: "lower", concern: "partner" }],
    });
    const report = prepareConsequences(seed, plan);
    assert.equal(report.audit.cases.length, 1);
    assert.deepEqual(report.audit.plan.opening.probes, plan.opening.probes);
    if (day === 26) {
      assert.equal(report.questions[0].input.day, 30);
      assert.equal(report.audit.links[0].probe, undefined);
    } else {
      assert.deepEqual(report.questions, []);
      assert.deepEqual(report.audit.plan.opening.observations, plan.opening.observations);
      assert.equal(report.audit.cases[0].resolvedDay, day === 27 ? 30 : null);
    }
  }
});

test("Two requesters can interpret the same lab answer differently without sharing their aims or updates", () => {
  const { seed, plan } = fixture();
  const [e] = seed.exposures;
  // The same third person hears both requests but gets no copy.
  seed.actors.push({ ...seed.actors[1], id: "third", name: "third" });
  for (const a of seed.actors.slice(0, 2)) a.views = [{ partner: "third", trust: 75 }];
  seed.exposures.push({ ...e, actor: "partner", cues: [{ ...e.cues[0], concern: "partner" }] });
  const o = plan.opening,
    actor = "partner";
  plan.actors.push(actor);
  o.policies.push({ ...o.policies[0], actor });
  o.probes.push({ ...o.probes[0], actor, id: "another", fact: "other" });
  o.decisions.push({ ...o.decisions[0], actor, id: "act2", fact: "other" });
  o.aims.push({ ...o.aims[0], actor, wording: "Defend my work." });
  o.observations.push({ ...o.observations[0], actor, id: "other", text: "I noticed a claim." });
  o.witnesses.push({ actor, day: 1, decision: "act2" });
  const prepared = prepareConsequences(seed, plan);
  assert.equal(prepared.questions.length, 2);
  const [a, b] = prepared.questions;
  assert.equal(a.input.observation, b.input.observation);
  assert.notEqual(a.input.candidates[0].goals[0], b.input.candidates[0].goals[0]);
  const result = replayConsequences(prepared, [
    { ...a, reply: unclear },
    {
      ...b,
      reply: {
        choice: 1,
        quote: b.input.observation,
        basis: "observed",
        belief: "I think it helped.",
        confidence: "tentative",
        effects: ["gain"],
      },
    },
  ]);
  assert.equal(result.trace.filter((t) => t.delta).length, 1);
  assert.equal(result.choices.filter((c) => c.lessons.length).length, 1);
});
