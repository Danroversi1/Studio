import assert from "node:assert/strict";
import { test } from "node:test";
import { readRoutePolicy, routeSetting, scheduledRoutes } from "../../app/projects/[projectId]/world/briefing/rehearsal/route-setting";

const off = { enabled: false, current_enabled: false, schedule_version: 2, version: 1 };

test("absent film settings preserve the shape of an untagged seed, including before migration", t => {
  const warn = t.mock.method(console, "warn", () => {});
  const absent = { data: null, error: null };
  assert.deepEqual(routeSetting(absent), { current: false, next: false, version: 0 });
  assert.deepEqual(scheduledRoutes(absent), {});
  assert.equal(warn.mock.callCount(), 0);
  for (const code of ["PGRST205", "42P01"]) {
    const missing = { data: null, error: { code } };
    assert.equal(routeSetting(missing), null);
    assert.deepEqual(scheduledRoutes(missing), {});
  }
  assert.equal(warn.mock.callCount(), 2);
});

test("the worker uses only the current generation's policy while the panel shows both choices", () => {
  for (const current of [true, false]) for (const next of [true, false]) {
    const result = { data: { ...off, enabled: next, current_enabled: current }, error: null };
    assert.deepEqual(routeSetting(result, 2), { current, next, version: 1 });
    assert.deepEqual(scheduledRoutes(result), current ? { routeLearning: true, routeVersion: 2 } : {});
    assert.equal(routeSetting(result, 1), null);
  }
});

test("failed or malformed policy reads default to off with only a fixed warning", t => {
  const warn = t.mock.method(console, "warn", () => {});
  const failed = [
    { data: { ...off, current_enabled: true }, error: { code: "PRIVATE_TEST_ERROR" } },
    { data: { ...off, version: 0 }, error: null },
    { data: { ...off, schedule_version: 0, current_enabled: true }, error: null },
    { data: { ...off, current_enabled: "false" as unknown as boolean }, error: null },
  ];
  for (const result of failed) {
    assert.equal(routeSetting(result), null);
    assert.deepEqual(scheduledRoutes(result), {});
  }
  assert.equal(warn.mock.callCount(), failed.length);
  for (const call of warn.mock.calls)
    assert.deepEqual(call.arguments, ["Route learning setting unavailable. A fresh rehearsal will start with it off."]);
});

test("a rejected or thrown policy lookup leaves other daily data available", async t => {
  const warn = t.mock.method(console, "warn", () => {});
  const error = new Error("PRIVATE_TEST_ERROR");
  for (const read of [() => Promise.reject(error), () => { throw error; }]) {
    const [runs, result] = await Promise.all([Promise.resolve(["history"]), readRoutePolicy(read)]);
    assert.deepEqual(runs, ["history"]);
    assert.equal(routeSetting(result), null);
    assert.deepEqual(scheduledRoutes(result), {});
  }
  assert.equal(warn.mock.callCount(), 2);
  assert.doesNotMatch(JSON.stringify(warn.mock.calls.map(c => c.arguments)), /PRIVATE_TEST_ERROR/);
  await assert.rejects(Promise.all([Promise.reject(error), readRoutePolicy(() => Promise.resolve({data: off, error: null}))]), error);
});

test("the panel reflects the saved generation when a first-day lookup recovers", () => {
  const recovered = { data: { ...off, enabled: true, current_enabled: true }, error: null };
  assert.deepEqual(routeSetting(recovered, 2, false), { current: false, next: true, version: 1 });
  assert.deepEqual(routeSetting(recovered, 2), { current: true, next: true, version: 1 });
  assert.deepEqual(routeSetting({ data: off, error: null }, 2, true), { current: true, next: false, version: 1 });
  assert.equal(routeSetting(null, 2, true), null);
});
