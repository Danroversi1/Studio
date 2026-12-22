import assert from "node:assert/strict";
import test from "node:test";
import {
  compareLearning,
  creditOptions,
  preferred,
  type Attribution,
  type Trial,
} from "../../lib/rehearsal/learning";

function fixture(): Trial {
  const person = { actor: "A", situation: "inspection" };
  return {
    seed: "fixed",
    policies: [{ ...person, prior: { verify: 0.21, conceal: 0.18 } }],
    observations: [
      { id: "fault", actor: "A", day: 1, text: "The gauge failed.", outcome: "fault-v1" },
      {
        id: "delay",
        actor: "A",
        day: 7,
        text: "The launch was postponed.",
        outcome: "delay-v1",
      },
    ],
    witnesses: [{ actor: "A", decision: "withheld", day: 2 }],
    decisions: [
      {
        ...person,
        id: "withheld",
        day: 2,
        action: "conceal",
        fact: "fault",
        aims: [{ id: "safety", weight: 1 }],
      },
    ],
    attributions: [
      {
        decision: "withheld",
        observation: "delay",
        cause: "My silence bought us time.",
        confidence: 0.8,
        progress: [{ aim: "safety", value: 0.9 }],
      },
    ],
    probes: [
      { ...person, id: "before", day: 7, fact: "fault" },
      { ...person, id: "next", day: 8, fact: "fault" },
    ],
  };
}

test("One delayed perceived success can change the next move. Both controls keep the same evidence and draws", () => {
  const t = fixture(),
    original = structuredClone(t);
  const { trace, choices } = compareLearning(t);
  const [first, next] = choices;
  assert.equal(trace[0].decisionDay, 2);
  assert.equal(trace[0].day, 7);
  assert.equal(trace[0].witnessed, t.observations[1].text);
  assert.equal(trace[0].cause, t.attributions[0].cause);
  assert.equal(trace[0].reward, 0.9);
  assert.equal(trace[0].delta, 0.05);
  assert.deepEqual(first.before, first.after);
  assert.deepEqual(first.lessons, []);
  assert.deepEqual([next.before.conceal, next.after.conceal], [0.18, 0.23]);
  assert.deepEqual([next.off, next.on], ["verify", "conceal"]);
  assert.deepEqual(next.lessons, ["delay"]);
  assert.deepEqual(t, original);
  const without = compareLearning({ ...t, observations: t.observations.slice(0, 1) }).choices[1];
  assert.equal(without.draw, next.draw);
  assert.equal(without.off, without.on);
  assert.deepEqual(compareLearning(structuredClone(t)), { trace, choices });
});

test("Authorized goals determine weights, including the cost to an existing commitment", () => {
  const t = fixture();
  t.decisions[0].aims.push({ id: "trust", weight: 3 });
  t.attributions[0].progress.push({ aim: "trust", value: -0.3 });
  const neutral = compareLearning(t).trace[0];
  assert.equal(neutral.reason, "neutral");
  assert.equal(neutral.delta, 0);
  t.attributions[0].progress[1].value = -0.7;
  const lesson = compareLearning(t).trace[0];
  assert.equal(lesson.reward, -0.3);
  assert.equal(lesson.delta, -0.0384);
  assert.deepEqual(
    lesson.components?.map((c) => c.weight),
    [0.25, 0.75],
  );
  const costs = t.attributions[0].progress;
  for (const progress of [
    [],
    costs.slice(0, 1),
    [costs[0], costs[0]],
    [costs[0], { aim: "applause", value: 1 }],
    [costs[0], { aim: "trust", value: 2 }],
  ]) {
    const result = compareLearning({ ...t, attributions: [{ ...t.attributions[0], progress }] });
    assert.equal(result.trace[0].reason, "aims");
    assert.equal(result.trace[0].delta, 0);
  }
});

test("Unknown cause, unsupported confidence and conflicting attributions remain visible without credit", () => {
  const t = fixture(),
    entry = t.attributions[0];
  for (const partial of [{ cause: " " }, { confidence: 0 }, { confidence: 1.1 }, { confidence: NaN }]) {
    const { trace, choices } = compareLearning({ ...t, attributions: [{ ...entry, ...partial }] });
    assert.equal(trace[0].reason, "unclear");
    assert.equal(trace[0].day, 7);
    assert.equal(trace[0].witnessed, t.observations[1].text);
    assert.deepEqual(choices[1].before, choices[1].after);
  }
  const result = compareLearning({
    ...t,
    attributions: [entry, { ...entry, cause: "My silence had a cost." }],
  });
  assert(result.trace.every((l) => l.reason === "ambiguous" && !l.delta));
});

test("Only the observer's own dated, eligible decisions are possible causes", () => {
  const t = fixture(),
    outcome = t.observations[1];
  const all = [
    ...t.decisions,
    { ...t.decisions[0], id: "other", actor: "B" },
    { ...t.decisions[0], id: "later", day: 10 },
    { ...t.decisions[0], id: "alternative" },
    { ...t.decisions[0], id: "same-day", day: 7 },
    { ...t.decisions[0], id: "unseen" },
  ];
  const witnesses = all.slice(0, -1).map((d) => ({ actor: "A", decision: d.id, day: d.day }));
  const log = { decisions: all, witnesses, observations: t.observations };
  assert.deepEqual(
    creditOptions(outcome, log).map((d) => d.id),
    ["alternative", "withheld"],
  );
  assert.deepEqual(
    creditOptions(outcome, { ...log, witnesses: [{ actor: "A", decision: "withheld", day: 7 }] }),
    [],
  );
  const exclusions = [{ decision: "withheld", reason: "Separate launch." }];
  assert.deepEqual(
    creditOptions({ ...outcome, exclusions }, log).map((d) => d.id),
    ["alternative"],
  );
  for (const change of [{ actor: "B" }, { day: 1 }, { day: 2 }, { exclusions }]) {
    const rejected = compareLearning({ ...t, observations: [t.observations[0], { ...outcome, ...change }] });
    assert.equal(rejected.trace[0].reason, "unavailable");
    assert.equal(rejected.trace[0].witnessed, undefined);
    assert.equal(rejected.trace[0].cause, undefined);
    assert.equal(rejected.choices[1].on, rejected.choices[1].off);
  }
});

test("Syndication and retries pay once. A later correction changes the future only on receipt", () => {
  const t = fixture(),
    original = t.observations[1],
    a = t.attributions[0];
  t.observations.push(
    { ...original, id: "copy", day: 9 },
    { ...original, id: "correction", day: 15, outcome: "delay-v2", text: "An outage caused the delay." },
  );
  t.attributions.push(
    a,
    { ...a, observation: "copy" },
    {
      ...a,
      observation: "correction",
      cause: "I damaged trust for nothing.",
      progress: [{ aim: "safety", value: -1 }],
    },
  );
  t.probes.push({ ...t.probes[1], id: "final", day: 30 });
  const output = compareLearning(t);
  assert.deepEqual(
    output.trace.map((l) => l.reason),
    ["updated", "duplicate", "duplicate", "updated"],
  );
  assert.deepEqual(
    output.choices.map((c) => c.after.conceal),
    [0.18, 0.23, 0.18],
  );
  assert.deepEqual(output.choices[2].lessons, ["delay", "correction"]);
  assert.deepEqual(
    compareLearning({
      ...t,
      observations: [...t.observations].reverse(),
      attributions: [...t.attributions].reverse(),
    }),
    output,
  );
});

test("Daily cap counts absolute movement across distinct outcomes, even after a reversal", () => {
  const t = fixture();
  const change = (observation: string, value: number): Attribution => ({
    ...t.attributions[0],
    observation,
    confidence: 1,
    progress: [{ aim: "safety", value }],
  });
  t.observations.push(...["e", "f"].map((id) => ({ ...t.observations[1], id, outcome: id })));
  t.attributions = [change("delay", 0.48), change("e", -1), change("f", 1)];
  const result = compareLearning(t);
  assert.deepEqual(
    result.trace.map((l) => l.delta),
    [0.03, -0.02, 0],
  );
  assert.equal(result.trace[2].reason, "limit");
  assert.equal(result.choices[1].after.conceal, 0.19);
});

test("Preference updates cannot transfer across people or situations", () => {
  const t = fixture();
  t.observations.push({ ...t.observations[0], id: "other-fact", actor: "B" });
  for (const actor of ["A", "B"]) {
    const person = { actor, situation: actor === "A" ? "travel" : "inspection" };
    t.policies.push({ ...person, prior: { ...t.policies[0].prior } });
    t.probes.push({ ...person, id: "probe-" + actor, day: 12, fact: actor === "A" ? "fault" : "other-fact" });
  }
  const { choices } = compareLearning(t);
  for (const c of choices.slice(2)) {
    assert.equal(c.before.conceal, 0.18);
    assert.deepEqual(c.before, c.after);
    assert.deepEqual(c.lessons, []);
  }
});

test("Exploration uses feasible actions only and cannot expose a secret, invent a recipient or bypass identity", () => {
  const t = fixture();
  t.observations[0].actor = "B";
  t.policies[0].prior = { confront: 0.9, escalate: 0.8, conceal: 0.7, wait: 0.1, verify: 0.2 };
  t.probes = Array.from({ length: 1024 }, (_, i) => ({
    ...t.probes[1],
    id: "sample-" + i,
    recipient: i % 2 ? "A" : undefined,
  }));
  const { trace, choices } = compareLearning(t);
  assert.equal(trace[0].reason, "infeasible");
  assert(choices.every((c) => c.on === c.off && ["verify", "wait"].includes(c.on)));
  assert(choices.some((c) => c.explore && c.on === "wait"));
  assert(choices.some((c) => c.explore && c.on === "verify"));
  assert.deepEqual(compareLearning({ ...t, probes: [...t.probes].reverse() }).choices.reverse(), choices);
  t.observations[0].actor = "A";
  t.observations[0].day = 9;
  t.probes = [{ ...t.probes[0], recipient: "B" }];
  const early = compareLearning(t);
  assert.equal(early.trace[0].reason, "infeasible");
  assert.deepEqual(early.choices[0].before, { wait: 0.1, verify: 0.2, confront: 0.9, escalate: 0.8 });
});

test("Ambiguous source identities and invalid priors fail closed", () => {
  const t = fixture();
  assert.throws(
    () => compareLearning({ ...t, observations: [...t.observations, t.observations[0]] }),
    /ambiguous/,
  );
  assert.throws(() => compareLearning({ ...t, policies: [...t.policies, t.policies[0]] }), /ambiguous/);
  t.policies[0].prior.verify = 3;
  assert.throws(() => compareLearning(t), /Invalid/);
});

test("A confident outcome can leave the preferred action unchanged. A missing cause is inspectable", () => {
  const t = fixture();
  t.policies[0].prior.verify = 0.8;
  const result = compareLearning(t);
  assert.equal(result.trace[0].delta, 0.05);
  assert.equal(result.choices[1].on, result.choices[1].off);
  t.attributions = [{ observation: "delay", decision: "", cause: "", confidence: 0, progress: [] }];
  const missed = compareLearning(t).trace[0];
  assert.equal(missed.reason, "unclear");
  assert.equal(missed.witnessed, t.observations[1].text);
  assert.equal(missed.day, 7);
  assert.equal(missed.delta, 0);
});

test("An unauthorized attribution cannot erase another person's lesson or use its own premise as a reward", () => {
  const t = fixture();
  t.decisions.push({ ...t.decisions[0], id: "foreign", actor: "B" });
  t.attributions.push({ ...t.attributions[0], decision: "foreign" });
  const result = compareLearning(t);
  assert.deepEqual(
    result.trace.map((l) => l.reason),
    ["unavailable", "updated"],
  );
  t.decisions[0].day = t.witnesses[0].day = 7;
  t.decisions[0].fact = "delay";
  assert(compareLearning(t).trace.every((l) => l.reason === "unavailable"));
});

test("No whitelist or unexplained, foreign, repeated or invented veto can shape a candidate list", () => {
  const t = fixture();
  const veto = { decision: "withheld", reason: "Different review" };
  t.decisions.push({ ...t.decisions[0], id: "other", actor: "B" });
  for (const patch of [
    { credits: ["withheld"] },
    { exclusions: [{ ...veto, reason: "  " }] },
    { exclusions: [veto, veto] },
    { exclusions: [{ ...veto, decision: "other" }] },
    { exclusions: [{ ...veto, decision: "missing" }] },
  ]) {
    const copy = structuredClone(t);
    Object.assign(copy.observations[1], patch);
    assert.throws(() => compareLearning(copy), /exclusion/);
  }
  assert.equal(compareLearning({ ...t, witnesses: [] }).trace[0].reason, "unavailable");
});

test("No movement consumes no credit. A later supported receipt can move the preference exactly once", () => {
  for (const [value, reason] of [
    [0, "neutral"],
    [0.18, "unchanged"],
    [1, "limit"],
  ] as const) {
    const t = fixture();
    const [a] = t.attributions;
    const [, o] = t.observations;
    if (reason === "limit") {
      t.observations.push({ ...o, id: "cap", outcome: "other" });
      t.attributions.push({ ...a, observation: "cap" });
    }
    t.observations.push({ ...o, id: "again", day: 8 }, { ...o, id: "final", day: 9 });
    t.attributions.push({ ...a, observation: "again" }, { ...a, observation: "final" });
    a.progress = [{ aim: "safety", value }];
    const result = compareLearning(t);
    assert.deepEqual(
      result.trace.slice(-3).map((x) => x.reason),
      [reason, "updated", "duplicate"],
    );
  }
});

test("Equal values use a stable independent tie draw for both arms without favoring wait", () => {
  const t = fixture();
  t.policies[0].prior = { wait: 0, verify: 0, conceal: -1 };
  t.attributions = [];
  t.probes = Array.from({ length: 100 }, (_, i) => ({ ...t.probes[0], id: String(i) }));
  const choices = compareLearning(t).choices.filter((c) => !c.explore);
  assert.deepEqual(new Set(choices.map((c) => c.off)), new Set(["wait", "verify"]));
  assert(
    choices.every((c) => c.off === c.on && c.off === c.tieOrder.find((a) => a === "wait" || a === "verify")),
  );
  assert.deepEqual(
    compareLearning({ ...t, probes: t.probes.slice().reverse() })
      .choices.reverse()
      .filter((c) => !c.explore),
    choices,
  );
});

test("Lowering a losing member of a three-way tie cannot swap the remaining two", () => {
  const order = ["verify", "wait", "conceal"] as const;
  for (const wait of [0.8, 0.785]) {
    assert.equal(preferred({ wait, verify: 0.8, conceal: 0.8 }, [...order]), "verify");
  }
});

test("A syndicated copy of a fact known before acting cannot become the action's consequence", () => {
  const t = fixture();
  t.observations[1].outcome = t.observations[0].outcome;
  assert.deepEqual(creditOptions(t.observations[1], t), []);
  assert.equal(compareLearning(t).trace[0].reason, "unavailable");
  t.observations[1].outcome = "correction";
  t.observations.push({ ...t.observations[0], actor: "B", id: "other", outcome: "correction" });
  assert.equal(compareLearning(t).trace[0].reason, "updated");
});
