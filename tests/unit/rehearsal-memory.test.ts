import test from "node:test";
import assert from "node:assert/strict";
import { createMemory, remember } from "../../lib/rehearsal/memory";
import type { Cue, Pressure } from "../../lib/rehearsal/types";

const fear: Pressure = {
  id: "review",
  title: "The lab may bypass independent review",
  test: "A second lab reproduces the test.",
  kind: "Fear",
  intensity: 70,
  fade: 0,
  commitment: "Private wording",
};
function signal(day: number, effect: Cue["effect"]): Cue {
  const date = "2026-12-0" + day;
  return {
    id: "market:review:" + date,
    subject: "market:review",
    type: "Market",
    title: "Will independent review be waived?",
    date,
    recorded: date,
    concern: fear.id,
    effect,
    reason: "Private rule",
    stress: 0,
    happiness: 0,
  };
}

test("A second reversal recalls both the first impression and the intervening change", () => {
  const memory = createMemory();
  const source = signal(1, "raise");
  assert.equal(remember(memory, 4, source, fear), undefined);
  source.title = "A retitled contract";
  const reversal = remember(memory, 6, signal(2, "lower"), fear)!;
  assert.equal(reversal.day, 4);
  assert.equal(reversal.original.date, "2026-12-01");
  assert.equal(reversal.title, "Will independent review be waived?");
  assert.match(reversal.first, /urgent/);
  assert.match(reversal.now, /wait/);
  assert.equal(reversal.action, "verify");
  const saved = structuredClone(reversal);
  assert.equal(remember(memory, 7, signal(3, "lower"), fear), undefined);
  const back = remember(memory, 9, signal(4, "raise"), fear)!;
  assert.deepEqual(back.original, reversal.original);
  assert.deepEqual(back.previous, reversal.current);
  assert.equal(back.previous.day, 6);
  assert.equal(back.current.day, 9);
  assert.equal(back.current.reading, back.first);
  assert.match(back.reason, /first impression/);
  assert.equal(back.action, "consult");
  assert.deepEqual(reversal, saved);
  assert(!JSON.stringify(back).includes("Private"));
});

test("One actor's evidence cannot create another actor's memory or reinterpret a different concern", () => {
  const a = createMemory(),
    b = createMemory();
  const hope: Pressure = { ...fear, id: "deadline", title: "Meet the deadline", kind: "Aspiration" };
  remember(a, 1, signal(1, "raise"), fear);
  assert.equal(remember(b, 2, signal(2, "lower"), fear), undefined);
  assert.equal(remember(a, 2, { ...signal(2, "lower"), concern: hope.id }, hope), undefined);
  const next = remember(a, 3, { ...signal(3, "raise"), concern: hope.id }, hope)!;
  assert.equal(next.aim, hope.title);
  assert.match(next.now, /opening/);
  assert.equal(next.action, "verify");
  assert.equal(next.day, 2);
  const revision = remember(a, 4, signal(4, "lower"), fear)!;
  assert.equal(revision.aim, fear.title);
  assert.equal(revision.day, 1);
});

test("Only a new observation on a later story day can revise an impression", () => {
  const memory = createMemory();
  remember(memory, 5, signal(1, "raise"), fear);
  assert.equal(remember(memory, 4, signal(2, "lower"), fear), undefined);
  assert.equal(remember(memory, 5, signal(2, "lower"), fear), undefined);
  assert.equal(remember(memory, 6, signal(1, "lower"), fear), undefined);
  assert.equal(remember(memory, 7, { ...signal(2, "lower"), concern: "other" }, fear), undefined);
  const revision = remember(memory, 8, signal(2, "lower"), fear)!;
  assert.equal(revision.previous.day, 5);
  assert.equal(revision.current.day, 8);
  assert.equal(revision.current.id, signal(2, "lower").id);
});

test("Different sources can redirect a concern without confirming each other", () => {
  const memory = createMemory();
  const report: Cue = {
    ...signal(1, "uncertain"),
    type: "Report",
    subject: "story:independent-test",
    id: "item:1",
    title: "Lab proposes a review",
  };
  remember(memory, 1, report, fear);
  const reconsidered = remember(memory, 2, signal(2, "lower"), fear)!;
  assert.equal(reconsidered.original.title, report.title);
  assert.match(reconsidered.reason, /cannot establish/);
  const other = remember(
    memory,
    3,
    {
      ...signal(3, "raise"),
      id: "market:deadline:3",
      subject: "market:deadline",
      title: "Will the release happen this month?",
    },
    fear,
  )!;
  assert.match(other.reason, /two contracts/);
  assert.doesNotMatch(other.reason, /same market/);
  const uncertain = remember(memory, 4, { ...report, id: "item:2", subject: "story:second-test" }, fear)!;
  assert.equal(uncertain.action, "verify");
  assert.match(uncertain.next, /check the new lead/i);
});
