import assert from "node:assert/strict";
import { test } from "node:test";
import { routeSetting, scheduledRoutes } from "../../app/projects/[projectId]/world/briefing/rehearsal/route-setting";

const off = { enabled: false, current_enabled: false, schedule_version: 2, version: 1 };

test("absent film settings preserve the shape of an untagged seed, including before migration", () => {
  const absent = { data: null, error: null };
  assert.deepEqual(routeSetting(absent), { current: false, next: false, version: 0 });
  assert.deepEqual(scheduledRoutes(absent), {});
  for (const code of ["PGRST205", "42P01"]) {
    const missing = { data: null, error: { code } };
    assert.equal(routeSetting(missing), null);
    assert.deepEqual(scheduledRoutes(missing), {});
  }
});

test("the worker uses only the current generation's policy while the panel shows both choices", () => {
  for (const current of [true, false]) for (const next of [true, false]) {
    const result = { data: { ...off, enabled: next, current_enabled: current }, error: null };
    assert.deepEqual(routeSetting(result, 2), { current, next, version: 1 });
    assert.deepEqual(scheduledRoutes(result), current ? { routeLearning: true } : {});
    assert.equal(routeSetting(result, 1), null);
  }
});

test("failed or incomplete policy reads cannot silently change a generation", () => {
  for (const result of [
    { data: null, error: { code: "42501" } },
    { data: { ...off, version: 0 }, error: null },
    { data: { ...off, schedule_version: 0, current_enabled: true }, error: null },
    { data: { ...off, current_enabled: "false" as unknown as boolean }, error: null },
  ]) {
    assert.equal(routeSetting(result), null);
    assert.throws(() => scheduledRoutes(result), /Incomplete route learning setting/);
  }
});
