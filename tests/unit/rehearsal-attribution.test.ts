import assert from "node:assert/strict";
import test from "node:test";
import {
  attributionRequest,
  captureLearning,
  replayLearning,
  type Opening,
} from "../../lib/rehearsal/attribution";

const ctx = { actor: "one", situation: "safety" };
const fact = { actor: "one", id: "fault", outcome: "check", day: 1, text: "The test failed.", credits: [] };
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
        credits: ["held", "someone", "future"],
      },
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
    { choice: 0, quote: "", belief: "", confidence: "unclear", effects: [] },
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
