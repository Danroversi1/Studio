import assert from "node:assert/strict";
import test from "node:test";
import { followSwitch } from "../../lib/rehearsal/retention";
import type { Act, Path, Slip } from "../../lib/rehearsal/report-practice";

function fixture() {
  const act = (day: number, action: "verify" | "wait"): Act => ({
    day,
    file: day,
    role: "requester",
    id: "f" + day,
    action,
    draw: 0.6,
    explore: false,
    strict: true,
    below: false,
    values: { wait: action === "wait" ? 0.15 : 0.1, verify: 0.12 },
  });
  const tried = {
    ...act(1, "wait"),
    values: { wait: 0.1, verify: 0.12 },
    explore: true,
    draw: 0.01,
    below: true,
  };
  const choice = act(5, "wait"),
    baseline = act(5, "verify");
  const learned: Slip = { role: tried.role, id: tried.id, file: 1, day: 4, usable: true };
  const loss: Slip = { role: choice.role, id: choice.id, file: 5, day: 8, usable: false };
  const credit = { ...learned, action: tried.action, before: 0.1, after: 0.15, delta: 0.05 };
  const on: Path = {
    acts: [tried, choice, act(8, "wait"), act(9, "verify")],
    slips: [learned, loss],
    credits: [credit, { ...loss, action: choice.action, before: 0.15, after: 0.1, delta: -0.05 }],
  };
  const run = {
    on,
    off: { acts: [tried, baseline], slips: [learned], credits: [] },
    summary: {
      index: 0,
      choice,
      baseline,
      reason: "pass",
      proof: { tried, credit, day: 5, restored: "verify" },
      exchange: true,
      tried: true,
      credited: true,
    },
  };
  const suppressed = structuredClone(on);
  suppressed.credits.pop();
  suppressed.acts[3] = act(9, "wait");
  const lost = structuredClone(suppressed);
  lost.slips.pop();
  const score = () =>
    followSwitch(run, (c) => {
      assert.equal(c.suppress ?? c.undelivered, choice.id);
      return c.suppress ? suppressed : lost;
    })!;
  return { on, score, lost, suppressed, act };
}

test("Reversal requires two independent interventions after the loss, preserving earlier experience", () => {
  const { score, suppressed, lost } = fixture();
  const result = score();
  assert.equal(result.reason, "reversed");
  assert.equal(result.repeated, true);
  assert.equal(result.weakened, true);
  assert.equal(result.next?.day, 9);
  suppressed.slips.pop();
  assert.equal(score().reason, "not isolated");
  lost.acts[2].action = "verify";
  assert.equal(score().omitted, undefined);
});

test("An earlier return or an expired window cannot be caused by a later receipt", () => {
  const { score, on, act } = fixture();
  on.acts[2] = act(8, "verify");
  assert.equal(score().reason, "already returned");
  on.acts.pop();
  assert.equal(score().reason, "no later opportunity");
  assert.equal(score().weakened, true);
  assert.equal(score().repeated, false);
  on.credits.pop();
  assert.equal(score().reason, "no negative credit");
  on.slips.pop();
  assert.equal(score().reason, "unreceived");
});

test("An exploratory return, tie, changed draw, or altered information fails the causal test", () => {
  for (const edit of [
    (p: Path) => (p.acts[3].strict = false),
    (p: Path) => (p.acts[3].explore = true),
    (p: Path) => (p.acts[3].draw = 0.8),
    (p: Path) => (p.slips[0].usable = false),
    (p: Path) => (p.acts[3].values.confront = 0.02),
  ]) {
    const { lost, score } = fixture();
    edit(lost);
    assert.equal(score().reason, "not isolated");
  }
  const { on, score } = fixture();
  on.acts[3].explore = true;
  assert.equal(score().reason, "no strict return");
});
