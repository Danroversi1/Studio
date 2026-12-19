import assert from "node:assert/strict";
import test from "node:test";
import { createMind, observe, predict, surprise } from "../../lib/rehearsal/mind";

test("each observer starts with a personal guess and learns only from visible actions", () => {
  const a = createMind(),
    b = createMind();
  assert.equal(predict(a, "B", "press", 49, 1).expected, "pause");
  assert.equal(predict(b, "A", "verify", 50, 1).expected, "verify");
  assert.equal(a.size, 0);
  const revision = observe(a, "B", 1, "pause", "consult");
  assert.equal(revision.nextExpected, "consult");
  assert.match(revision.update, /ask for help/);
  assert.equal(predict(a, "B", "press", 49, 2).expected, "consult");
  assert.equal(predict(a, "C", "press", 49, 2).expected, "pause");
  assert.equal(predict(b, "A", "verify", undefined, 2).expected, "verify");
  assert.deepEqual(surprise(a, 2), { target: "B", day: 1, expected: "pause", actual: "consult" });
  assert.equal(surprise(a, 3), undefined);
  assert.equal(surprise(b, 2), undefined);
});

test("a habitual response can survive one exception and then change", () => {
  const mind = createMind();
  observe(mind, "B", 1, "verify", "verify");
  observe(mind, "B", 2, "verify", "verify");
  const exception = observe(mind, "B", 3, "verify", "press");
  assert.equal(exception.nextExpected, "verify");
  const predicted = predict(mind, "B", "pause", undefined, 4);
  assert.match(predicted.basis, /Day 1 and Day 2.*Day 3/);
  assert.equal(predicted.expected, "verify");
  assert.equal(surprise(mind, 4)?.target, "B");
  const next = observe(mind, "B", 4, predicted.expected, "press");
  assert.equal(next.nextExpected, "press");
  assert.match(predict(mind, "B", "pause", undefined, 5).basis, /Day 3 and Day 4/);
  assert.equal(predict(mind, "B", "pause", undefined, 11).expected, "press");
  assert.equal(predict(mind, "B", "pause", undefined, 12).expected, "pause");
});

test("today and later observations cannot alter a prior prediction or count twice", () => {
  const mind = createMind();
  observe(mind, "B", 3, "press", "pause");
  const before = predict(mind, "B", "press", undefined, 5);
  const latest = observe(mind, "B", 5, "pause", "consult");
  assert.deepEqual(observe(mind, "B", 5, "pause", "consult"), latest);
  assert.deepEqual(observe(mind, "B", 5, "press", "verify"), latest);
  observe(mind, "B", 6, "consult", "press");
  observe(mind, "B", 7, "press", "press");
  assert.deepEqual(predict(mind, "B", "press", undefined, 5), before);
  assert.equal(predict(mind, "B", "press", undefined, 3).expected, "press");
  assert.match(predict(mind, "B", "press", undefined, 6).basis, /Mixed.*Day 5/);
  assert.equal(surprise(mind, 8), undefined);
});

test("simultaneous surprises do not depend on insertion order", () => {
  const a = createMind(),
    b = createMind();
  for (const id of ["Z", "D"]) observe(a, id, 12, "verify", "pause");
  for (const id of ["D", "Z"]) observe(b, id, 12, "verify", "pause");
  assert.deepEqual(surprise(a, 13), surprise(b, 13));
  assert.equal(surprise(a, 13)?.target, "D");
});
