import assert from "node:assert/strict";
import test from "node:test";
import { dailySetupIssue, setupWarning } from "../../lib/rehearsal/daily-setup";

const configured = {
  NEXT_PUBLIC_SUPABASE_URL: "https://database.example",
  SUPABASE_SERVICE_ROLE_KEY: "test-worker-value",
  CRON_SECRET: "test-scheduler-value",
};

test("configured servers have no setup warning", () => {
  const issue = dailySetupIssue(configured);
  assert.equal(issue, null);
  assert.equal(setupWarning(issue, "enable"), null);
  assert.equal(setupWarning(issue, "prepare"), null);
});

test("absent scheduler credentials prevent activation but do not block an existing manual run", () => {
  for (const CRON_SECRET of [undefined, "", "   "]) {
    const issue = dailySetupIssue({ ...configured, CRON_SECRET });
    assert.equal(issue, "scheduler");
    assert.match(setupWarning(issue, "enable")!, /automatically/);
    assert.equal(setupWarning(issue, "prepare"), null);
  }
});

test("a missing worker connection takes precedence and blocks both actions", () => {
  for (const key of ["NEXT_PUBLIC_SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY"]) {
    for (const value of [undefined, "", "   "]) {
      for (const env of [configured, { ...configured, CRON_SECRET: undefined }]) {
        const issue = dailySetupIssue({ ...env, [key]: value });
        assert.equal(issue, "worker");
        assert.ok(setupWarning(issue, "enable"));
        assert.ok(setupWarning(issue, "prepare"));
      }
    }
  }
});
