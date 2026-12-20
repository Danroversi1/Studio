import test from "node:test";
import assert from "node:assert/strict";
import { runJudgment, type Judgment } from "../../lib/ai/judgment-run";

const job: Judgment<string> = {
  project: "film",
  day: 3,
  purpose: "voice",
  input: { secret: "private phrase" },
  system: "test",
  schema: {},
  maxTokens: 500,
  parse(raw) {
    if (raw !== "valid") throw Error("Invalid");
    return raw;
  },
};
function fake() {
  const receipts: unknown[] = [];
  const auth = { uid: "uid", director: true, available: true, openDay: 3 };
  const reply = {
    text: '"valid"',
    complete: true,
    usage: { input_tokens: 1200, output_tokens: 240, debug: "Private reply" },
  };
  let calls = 0;
  const api = {
    session: async () => auth,
    generate: async () => {
      calls++;
      return reply;
    },
    bill: async (data: unknown) => {
      receipts.push(data);
    },
  };
  return { calls: () => calls, auth, reply, api, receipts };
}

test("No provider or ledger access without director, budget, signed identity, matching day and bounded inputs", async () => {
  for (const patch of [{ uid: "" }, { available: false }, { director: false }, { openDay: 4 }]) {
    const f = fake();
    Object.assign(f.auth, patch);
    await assert.rejects(runJudgment(job, f.api));
    assert.equal(f.calls(), 0);
    assert.equal(f.receipts.length, 0);
  }
  for (const patch of [{ input: "♥".repeat(8500) }, { maxTokens: 3001 }, { maxTokens: 0 }]) {
    const f = fake();
    await assert.rejects(runJudgment({ ...job, ...patch }, f.api));
    assert.equal(f.calls(), 0);
  }
});

test("The usage receipt excludes prompt, private answer and additional provider fields", async () => {
  const f = fake();
  assert.equal(await runJudgment(job, f.api), "valid");
  assert.deepEqual(f.receipts, [
    {
      p_project: "film",
      p_uid: "uid",
      p_model: "claude-haiku-5-5",
      p_ok: true,
      p_task: "private_voice",
      p_cost_usd: 0.0003,
      p_usage: { input_tokens: 1200, output_tokens: 240 },
    },
  ]);
});
test("Stopped, malformed and rejected replies are charged once with actual usage", async () => {
  for (const bad of [{ complete: false }, { text: "{" }, { text: '"unknown"' }]) {
    const f = fake();
    Object.assign(f.reply, bad);
    await assert.rejects(runJudgment(job, f.api));
    assert.equal(f.calls(), 1);
    assert.equal(f.receipts.length, 1);
    assert.match(JSON.stringify(f.receipts), /"p_ok":false/);
    assert.match(JSON.stringify(f.receipts), /"p_cost_usd":0.0003/);
  }
});
test("A transport or accounting error cannot automatically repeat a request", async () => {
  const f = fake();
  let charges = 0;
  await assert.rejects(
    runJudgment(job, {
      ...f.api,
      bill: async () => {
        charges++;
        throw Error("timeout");
      },
    }),
  );
  assert.equal(f.calls(), 1);
  assert.equal(charges, 1);
  let attempts = 0;
  await assert.rejects(
    runJudgment(job, {
      ...f.api,
      generate: async () => {
        attempts++;
        throw Error("timeout");
      },
    }),
  );
  assert.equal(attempts, 1);
  assert.equal(f.receipts.length, 1);
  assert.match(JSON.stringify(f.receipts), /"p_cost_usd":0,/);
});
