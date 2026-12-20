import assert from "node:assert/strict";
import test from "node:test";
import { attributionRequest, type Opening } from "../../lib/rehearsal/attribution";

function scene(): Opening {
  const act = {
    actor: "A",
    situation: "review",
    aims: [{ id: "goal", weight: 2 }],
    action: "verify" as const,
  };
  return {
    seed: "private",
    policies: [{ actor: "A", situation: "review", prior: { verify: 0.7, wait: 0.1 } }],
    probes: [],
    observations: [
      { actor: "A", id: "page", day: 1, outcome: "log", text: "One page is missing." },
      { actor: "B", id: "copy", day: 1, outcome: "log", text: "I removed the page." },
      { actor: "B", id: "other", day: 5, outcome: "outage", text: "The server went down." },
      {
        actor: "A",
        id: "notice",
        day: 5,
        outcome: "outage",
        text: "Review suspended.",
        exclusions: [{ decision: "omit", reason: "Separate review." }],
      },
      { actor: "A", id: "later", day: 6, outcome: "correction", text: "A server failed." },
    ],
    aims: [
      { actor: "B", id: "goal", day: 1, wording: "Hide my error." },
      { actor: "A", id: "goal", day: 1, wording: "Get the record right." },
    ],
    decisions: [
      { ...act, id: "hold", day: 3, action: "wait" },
      { ...act, id: "partner", day: 2, actor: "B", fact: "copy" },
      { ...act, id: "check", day: 2, fact: "page" },
      { ...act, id: "unseen", day: 2 },
      { ...act, id: "omit", day: 2 },
      { ...act, id: "today", day: 5 },
      { ...act, id: "future", day: 7 },
    ],
    witnesses: [
      { actor: "A", decision: "hold", day: 4 },
      { actor: "B", decision: "partner", day: 2 },
      { actor: "A", decision: "partner", day: 2 },
      { actor: "A", decision: "check", day: 2 },
      { actor: "B", decision: "unseen", day: 2 },
      { actor: "A", decision: "omit", day: 2 },
      { actor: "A", decision: "today", day: 5 },
      { actor: "A", decision: "future", day: 7 },
    ],
  };
}

test("The judge sees only the observer's receipt, witnessed earlier acts and their own dated evidence", () => {
  const goals = ["Get the record right."];
  assert.deepEqual(attributionRequest(scene(), "notice")?.input, {
    day: 5,
    observation: "Review suspended.",
    candidates: [
      { choice: 1, day: 2, action: "verify", fact: "One page is missing.", goals },
      { choice: 2, day: 3, action: "wait", fact: null, goals },
    ],
  });
});

test("Changing world truth, partner knowledge or later corrections cannot change the serialized request", () => {
  const opening = scene();
  const request = () => JSON.stringify(attributionRequest(opening, "notice")!.input);
  const original = request();
  for (const o of opening.observations) {
    if (o.actor === "B" || o.day > 5) o.text = "The chair resigned.";
    if (o.outcome === "outage") o.outcome = "resignation";
  }
  opening.aims[0].wording = "Protect the chair.";
  opening.policies[0].prior.verify = -0.5;
  opening.decisions.reverse();
  assert.equal(request(), original);
  opening.observations[0].text = "The log is intact.";
  assert.notEqual(request(), original);
});
