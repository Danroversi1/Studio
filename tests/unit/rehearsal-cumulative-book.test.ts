import assert from "node:assert/strict";
import test from "node:test";
import { decisionBook, type DecisionFact, type Route } from "../../lib/rehearsal/decision";
import { movement, type Lesson } from "../../lib/rehearsal/learning";
import type { Run, Seed, Step } from "../../lib/rehearsal/types";

const path: Run = { steps: [], scenes: [] };
const first: DecisionFact = { actor: "sender", concern: "release", subject: "report", id: "pair", day: 2 };
const seed: Seed = {
  day: 1,
  actors: [],
  exposures: [],
  regions: [],
  anchor: null,
  today: "2026-01-30",
  experience: {
    subject: "report",
    seed: "separate",
    situation: "review",
    trace: [],
    policies: ["sender", "reader"].map((actor) => ({
      actor,
      situation: "review",
      prior: { verify: 0.25, wait: 0.2, confront: 0 },
    })),
  },
};
function fixture(learning = true, trace: Lesson[] = []) {
  const book = decisionBook({ ...seed, experience: { ...seed.experience!, trace } }, learning);
  function pick(day: number, route: Route = "outside", fact: DecisionFact = first) {
    book.receive(fact);
    const step: Step = {
      actor: fact.actor,
      day,
      through: null,
      stress: 0,
      happiness: 0,
      burden: 0,
      response: "",
      shift: 0,
      changed: false,
      crossing: false,
    };
    return book.decide(path, step, fact, "other", route === "reader", route === "outside");
  }
  const original = pick(3);
  function apply(
    observation: string,
    day: number,
    options: Partial<Lesson> = {},
    route: Route = "outside",
    concern = first.concern,
  ) {
    return book.remember({
      route,
      concern,
      lesson: {
        actor: first.actor,
        decision: "initial",
        day,
        decisionDay: 3,
        observation,
        reason: "updated",
        action: "verify",
        situation: "review",
        reward: -0.5,
        confidence: 0.5,
        // Stale individual estimates must never replace the current preference.
        before: 0.25,
        after: 0.2125,
        delta: -0.0375,
        ...options,
      },
    });
  }
  return { book, pick, original, apply };
}

test("Overlapping exchanges use the effective value on receipt, with no same-day action changes", () => {
  const { book, pick, original, apply } = fixture();
  const a = apply("first", 5);
  assert.equal(a.after, 0.2125);
  assert.equal(pick(5).values.verify, 0.25);
  assert.equal(pick(6).values.verify, a.after);
  assert.equal(book.atReceipt(path, first, original, 6).values.verify, a.after);
  const b = apply("later", 7);
  assert.equal(b.before, a.after);
  assert.equal(b.after, movement(a.after!, -0.5, 0.5, 0));
  assert.equal(pick(7).values.verify, a.after);
  assert.equal(pick(8).values.verify, b.after);
  assert.equal(book.atReceipt(path, first, original, 7).values.verify, b.after);
  assert.equal(book.atReceipt(path, first, original, 4).values.verify, 0.25);
  assert.match(pick(8).why, /Day 5, Day 7/);
  assert.throws(() => apply("older", 6), /order/);
});

test("Reversals spend a shared daily cap, including across verification routes", () => {
  const { apply, pick } = fixture();
  assert.equal(apply("first", 4).delta, -0.0375);
  const back = apply("second", 4, { reward: 1 });
  assert.equal(back.before, 0.2125);
  assert.equal(back.delta, 0.0125);
  assert.equal(back.after, 0.225);
  const limit = apply("third", 4, {}, "private");
  assert.equal(limit.reason, "limit");
  assert.equal(limit.delta, 0);
  assert.equal(limit.after, 0.25);
  assert.equal(pick(5, "private").values.verify, 0.25);
  assert.equal(pick(5, "reader").values.verify, 0.25);
  assert.equal(pick(5).values.verify, 0.225);
  assert.equal(apply("other-action", 4, { action: "wait" }).delta, -0.035);
  assert.equal(apply("third", 5, {}, "private").after, 0.2125);
});

test("Credit follows actor and observation. Preferences stay within the concern and situation", () => {
  const { apply, pick } = fixture();
  const other = { ...first, actor: "reader", id: "theirs" };
  const separate = { ...first, concern: "funding", id: "second" };
  pick(3, "reader", other);
  pick(3, "outside", separate);
  assert.equal(apply("silence", 5, { reward: 0 }).reason, "neutral");
  const own = apply("silence", 5);
  assert.throws(() => apply("silence", 5, { action: "wait" }), /Duplicate/);
  assert.equal(pick(6, "reader", other).values.verify, 0.25);
  assert.equal(pick(6, "outside", separate).values.verify, 0.25);
  assert.equal(pick(6, "outside", { ...first, subject: "another", id: "another" }).values.verify, 0);
  assert.equal(apply("silence", 5, { actor: "reader" }, "reader").after, own.after);
  assert.throws(() => apply("future", 6, { decisionDay: 6 }), /Invalid/);
  assert.throws(() => apply("high", 6, { basis: "timing", confidence: 0.5 }), /Invalid/);
  assert.throws(() => apply("other", 6, { situation: "missing" }), /Unknown/);
});

test("A later lab reply preserves earlier route movements and flags competing task feedback", () => {
  const fact = { ...first, id: "next", day: 6 };
  const lab: Lesson = {
    decision: "lab",
    actor: first.actor,
    situation: "review",
    action: "verify",
    day: 6,
    observation: "next",
    reason: "updated",
    before: 0.25,
    after: 0.3,
    delta: 0.05,
  };
  const { book, pick, original, apply } = fixture(true, [lab]);
  apply("early", 4);
  book.learn(path, { id: "test", actor: first.actor, day: 3, subject: first.subject }, fact, "different");
  assert.throws(() => apply("conflict", 6), /Concurrent/);
  const latest = book.atReceipt(path, first, original, 6);
  assert.equal(latest.concurrent, true);
  assert.equal(latest.values.verify, 0.2625);
  assert.equal(pick(6).values.verify, 0.2125);
  assert.equal(pick(7).values.verify, 0.2625);
  assert.equal(pick(7, "private").values.verify, 0.3);
  assert.equal(apply("late", 7).before, 0.2625);
});

test("Learning off preserves the opening for all readings", () => {
  const { book, pick, original, apply } = fixture(false);
  assert.equal(apply("first", 4).delta, 0);
  assert.equal(apply("second", 5).delta, 0);
  assert.equal(book.atReceipt(path, first, original, 5).values.verify, 0.25);
  assert.equal(pick(6).values.verify, 0.25);
  assert.doesNotMatch(pick(6).why, /feedback/);
});
