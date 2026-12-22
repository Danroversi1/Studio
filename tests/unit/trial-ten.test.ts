import test from "node:test";
import assert from "node:assert/strict";
import { candidates, comparePractice } from "../../lib/rehearsal/trial-ten";
import { practice, type Practice, type Participant } from "../../lib/rehearsal/report-practice";

function example(): Practice {
  const party = (actor: string): Participant => ({
    actor,
    concern: actor + "-q",
    days: [1],
    source: "witnessed",
    through: 30,
    prior: { wait: 0, verify: 0.12 },
  });
  return { report: "fixture", start: 2, end: 30, requester: party("a"), partner: party("b") };
}

test("Only a strictly lower choice, acted on and experienced earlier, qualifies", () => {
  const path = practice(example(), 0, "neutral");
  const first = path.acts.find((a) => a.role === "requester")!;
  const slip = path.credits.find((c) => c.id === first.id)!;
  const next = { ...first, day: slip.day + 1 };
  first.below = true;
  assert.equal(candidates(path, next).length, 1);
  assert.deepEqual(candidates(path, { ...next, day: slip.day }), []);
  assert.deepEqual(candidates(path, { ...next, role: "partner" }), []);
  first.below = false;
  assert.deepEqual(candidates(path, next), []);
});

test("Two independent interventions must restore the whole decision prefix", () => {
  const input = example();
  // Synthetic fixtures exercise the scorer only. No film actor, data or calendar.
  let same = false,
    other = false,
    pass = false;
  for (let i = 0; i < 512 && !(same && other && pass); i++) {
    const { summary, on, off } = comparePractice(input, i, "neutral");
    if (!summary.choice) {
      same = true;
      continue;
    }
    if (!summary.proof) {
      other = true;
      continue;
    }
    const { tried, credit, day } = summary.proof;
    assert.ok(tried.below && tried.explore && day > credit.day && credit.day > tried.day);
    assert.ok(summary.choice.strict && summary.baseline!.strict && !summary.choice.explore);
    assert.equal(summary.choice.action, tried.action);
    const n = on.acts.findIndex((a) => a.id === summary.choice!.id);
    const prefix = (v: typeof on) => v.acts.slice(0, n + 1).map((a) => [a.id, a.action]);
    const seen = (v: typeof on) => v.slips.filter((s) => s.day < day);
    const suppressed = practice(input, i, "neutral", { suppress: credit.id });
    const missing = practice(input, i, "neutral", { undelivered: credit.id });
    assert.deepEqual(prefix(suppressed), prefix(off));
    assert.deepEqual(prefix(missing), prefix(off));
    assert.deepEqual(seen(suppressed), seen(on));
    assert.deepEqual(
      seen(missing),
      seen(on).filter((s) => s.id !== credit.id),
    );
    assert.notDeepEqual(prefix(on), prefix(off));
    pass = true;
  }
  assert.deepEqual([same, other, pass], [true, true, true]);
});
