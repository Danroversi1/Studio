import assert from "node:assert/strict";
import test from "node:test";
import {
  attributionRequest,
  captureLearning,
  replayLearning,
  type Opening,
} from "../../lib/rehearsal/attribution";

const ctx = { actor: "one", situation: "safety" };
const fact = { actor: "one", id: "fault", outcome: "check", day: 1, text: "The test failed." };
function opening(): Opening {
  return {
    seed: "trial-1",
    policies: [{ ...ctx, prior: { conceal: 0.18, verify: 0.21 } }],
    observations: [
      fact,
      {
        id: "result",
        actor: "one",
        day: 7,
        outcome: "actual cause is private",
        text: "My proposal got the launch delayed.",
      },
    ],
    witnesses: [
      { actor: "one", decision: "held", day: 2 },
      { actor: "two", decision: "someone", day: 2 },
      { actor: "one", decision: "future", day: 20 },
    ],
    decisions: [
      {
        ...ctx,
        id: "held",
        day: 2,
        action: "conceal",
        fact: "fault",
        aims: [
          { id: "safe", weight: 3 },
          { id: "trust", weight: 1 },
        ],
      },
      { ...ctx, actor: "two", id: "someone", day: 2, action: "verify", aims: [{ id: "secret", weight: 1 }] },
      {
        ...ctx,
        id: "future",
        day: 20,
        action: "escalate",
        recipient: "two",
        aims: [{ id: "safe", weight: 3 }],
      },
    ],
    aims: [
      { actor: "one", day: 1, id: "safe", wording: "Buy time for an audit." },
      { actor: "one", day: 1, id: "trust", wording: "Keep a promise." },
      { actor: "two", day: 1, id: "secret", wording: "Private motive." },
    ],
    probes: [
      { ...ctx, id: "later", day: 8, fact: "fault" },
      { ...ctx, id: "later2", day: 9, fact: "fault" },
    ],
  };
}
const answer = {
  basis: "observed",
  choice: 1,
  quote: "launch delayed",
  belief: "I think my silence made it possible.",
  confidence: "strong",
  effects: ["achieved", "unknown"],
};
test("A mistaken inference can affect a later choice, without the private cause or another person's aims", () => {
  const source = opening(),
    job = attributionRequest(source, "result")!;
  assert.doesNotMatch(JSON.stringify(job.input), /future|private|secret|actual cause|motive|0.18|weight/i);
  assert.equal(job.input.candidates.length, 1);
  assert.equal(attributionRequest(source, "fault"), null);
  const tape = captureLearning(source, new Map([["result", answer]]));
  source.decisions[0].aims[0].weight = 0;
  const result = replayLearning(tape);
  assert.equal(result.trace[0].reason, "unclear");
  assert.equal(result.trace[1].reward, 0.75);
  // The first draw falls in exploration. The same action in both
  // arms is a negative result, even though the preferences changed.
  const [explore, follow] = result.choices;
  assert.equal(explore.explore, true);
  assert.equal(explore.off, explore.on);
  assert.equal(follow.explore, false);
  assert.equal(follow.off, "verify");
  assert.equal(follow.on, "conceal");
  assert.deepEqual(replayLearning(JSON.parse(JSON.stringify(tape))), result);
  const reweighted = structuredClone(tape);
  reweighted.opening.decisions[0].aims[0].weight = 4;
  assert.throws(() => replayLearning(reweighted));
  tape.opening.observations[1].text = "A new story.";
  assert.throws(() => replayLearning(tape));
});
test("Unclear links and known personal costs can leave a control unchanged", () => {
  for (const reply of [
    { basis: "unclear", choice: 0, quote: "", belief: "", confidence: "unclear", effects: [] },
    { ...answer, effects: ["gain", "setback"] },
  ]) {
    const result = replayLearning(captureLearning(opening(), new Map([["result", reply]])));
    assert(result.choices.every((c) => c.on === c.off));
  }
});
test("The model cannot supply private causes, reward weights, unobserved quotations or missing actions", () => {
  const job = attributionRequest(opening(), "result")!;
  for (const patch of [
    { choice: 2 },
    { basis: "unclear" },
    { basis: "timing" },
    { basis: "world" },
    { confidence: "unclear" },
    { reward: 1 },
    { quote: "Nobody objected." },
    { effects: ["gain"] },
    { effects: ["win", "cost"] },
    { belief: "" },
  ])
    assert.throws(() => job.parse({ ...answer, ...patch }));
  const missing = opening();
  missing.aims[0].day = 5;
  assert.throws(() => attributionRequest(missing, "result"));
  assert.throws(() => captureLearning(opening(), new Map([["wrong", answer]])));
  assert.throws(() =>
    captureLearning(
      opening(),
      new Map([
        ["result", answer],
        ["fault", answer],
      ]),
    ),
  );
});

test("A justified exclusion is logged privately even when no request can be made", () => {
  const o = opening();
  const veto = { decision: "held", reason: "The notice concerns a separate launch." };
  o.observations[1].exclusions = [veto];
  const tape = captureLearning(o, new Map());
  assert.deepEqual(tape.rows[1].exclusions, [veto]);
  assert.equal(tape.rows[1].input, null);
  assert(replayLearning(tape).trace.every((l) => l.delta === 0));
  tape.rows[1].exclusions[0].reason = "Different explanation.";
  assert.throws(() => replayLearning(tape));
});

test("Blind fixtures distinguish a plausible timing mistake from a matched cause and abstention", () => {
  // Fixture truth is revealed to the evaluator only, after the recorded response.
  const o = opening();
  o.observations[1].text = "As I left the form blank, the launch date disappeared.";
  const timing = {
    ...answer,
    basis: "timing",
    quote: "the launch date disappeared",
    confidence: "tentative",
    belief: "I think leaving that box blank gave me time to check the fault.",
  };
  const abstain = { basis: "unclear", choice: 0, confidence: "unclear", quote: "", belief: "", effects: [] };
  const evaluate = (reply: unknown, actual: string) => {
    const tape = captureLearning(o, new Map([["result", reply]]));
    const lesson = replayLearning(tape).trace[1];
    const label = !lesson.decision ? "abstention" : lesson.decision === actual ? "matched" : "misreading";
    return { input: tape.rows[1].input, lesson, label };
  };
  const mistake = evaluate(timing, "outage"),
    correct = evaluate(timing, "held"),
    quiet = evaluate(abstain, "outage");
  assert.deepEqual([mistake.label, correct.label, quiet.label], ["misreading", "matched", "abstention"]);
  assert.deepEqual(mistake.input, correct.input);
  assert.deepEqual(mistake.lesson, correct.lesson);
  assert.equal(mistake.lesson.basis, "timing");
  assert.equal(mistake.lesson.confidence, 0.25);
  assert.equal(mistake.lesson.delta, 0.01425);
  assert.equal(quiet.lesson.delta, 0);
  assert.throws(() => evaluate({ ...timing, quote: "a server failed" }, "outage"), /Ungrounded/);
  assert.throws(() => evaluate({ ...timing, confidence: "plausible" }, "outage"), /Ungrounded/);
});

test("An invalid action, ambiguous day or already observed outcome cannot reach the judge", () => {
  const bad = opening();
  Object.assign(bad.decisions[0], { action: { private: "hidden" } });
  assert.throws(() => attributionRequest(bad, "result"), /action/);
  assert.throws(() => captureLearning(bad, new Map()), /Invalid/);
  const missing = opening();
  missing.aims[0].day = 1.5;
  assert.throws(() => attributionRequest(missing, "result"), /dated aim/);
  const copy = opening();
  copy.observations[1].outcome = fact.outcome;
  assert.equal(attributionRequest(copy, "result"), null);
});
