import assert from "node:assert/strict";
import test from "node:test";
import { practice, type Practice, type Participant } from "../../lib/rehearsal/report-practice";
import {
  bind,
  comparable,
  recall,
  intake,
  type Lesson,
  type Situation,
  type History,
  type ScopedAct,
} from "../../lib/rehearsal/situation-memory";
import { reversal, situationAt } from "../../lib/rehearsal/situation-reversal";

const identity: Situation = {
  kind: "documentary-check",
  actor: "one",
  partner: "two",
  concern: "A",
  version: "v1",
  role: "requester",
  request: null,
};
const fresh: Situation = { ...identity, concern: "B", version: "v2" };
const lesson: Lesson = {
  role: "requester",
  id: "requester/1",
  day: 4,
  file: 1,
  usable: false,
  action: "wait",
  before: 0.15,
  after: 0.1,
  delta: -0.05,
  context: identity,
  late: false,
};
function opening(): Practice {
  const person = (actor: string): Participant => ({
    actor,
    concern: "private-" + actor,
    through: 19,
    days: [1],
    source: "witnessed",
    prior: { wait: -0.6, verify: 0.6 },
  });
  return { report: "fiction:reference", start: 2, end: 19, requester: person("one"), partner: person("two") };
}
test("Explicit context equality within a case, and two distinct keys across cases", () => {
  assert.ok(comparable(identity, identity));
  assert.ok(comparable(identity, fresh, true));
  assert.ok(!comparable(identity, fresh));
  assert.ok(!comparable(identity, identity, true));
  for (const edit of [
    { actor: "three" },
    { partner: "three" },
    { role: "partner" as const },
    { kind: "other" },
    { request: "verify" as const },
    { concern: "" },
    { version: "" },
  ]) {
    assert.ok(!comparable(identity, { ...identity, ...edit }));
    assert.ok(!comparable(identity, { ...fresh, ...edit }, true));
  }
  for (const edit of [{ concern: "B" }, { version: "v2" }]) {
    assert.ok(!comparable(identity, { ...identity, ...edit }));
    assert.ok(!comparable(identity, { ...identity, ...edit }, true));
  }
  const reply = { ...identity, role: "partner" as const, request: "confront" as const };
  assert.ok(!comparable(reply, { ...reply, request: "verify" }));
});
test("Only personal, earlier feedback transfers. The half-life applies to each change and leaves priors intact", () => {
  const prior = { wait: 0.15, verify: 0.2 };
  assert.deepEqual(recall(prior, [lesson], fresh, 4), prior);
  assert.deepEqual(recall(prior, [lesson], fresh, 18), { wait: 0.125, verify: 0.2 });
  assert.deepEqual(recall(prior, [lesson], fresh, 32), { wait: 0.1375, verify: 0.2 });
  for (const edit of [{ actor: "three" }, { partner: "three" }, { kind: "other" }])
    assert.deepEqual(recall(prior, [lesson], { ...fresh, ...edit }, 18), prior);
  assert.deepEqual(prior, { wait: 0.15, verify: 0.2 });
});
test("An expired question stays closed even when a personal copy arrives later", () => {
  const o = opening();
  o.partner.through = 3;
  const original = practice(o, 1, "neutral");
  const history = bind(o, original);
  const late = history.lessons.find((l) => l.late)!;
  assert.equal(late.id, "partner/2");
  assert.ok(!original.credits.some((l) => l.id === late.id));
  assert.ok(!history.acts.some((a) => a.role === "partner" && a.day > 3));
  const act = intake(o, 1, history.lessons);
  const without = intake(
    o,
    1,
    history.lessons.filter((l) => !l.late),
  );
  assert.deepEqual(act[0], without[0]);
  assert.notDeepEqual(act[1].values, without[1].values);
  for (const control of [{ undelivered: late.id }, { suppress: late.id }]) {
    const h = bind(o, practice(o, 1, "neutral", control), control);
    assert.deepEqual(h.acts, history.acts);
    assert.ok(h.slips.some((s) => s.id === "requester/2"));
    assert.equal(
      h.slips.some((s) => s.id === late.id),
      !control.undelivered,
    );
    assert.deepEqual(intake(o, 1, h.lessons), without);
  }
  assert.throws(() => bind(o, { ...original, slips: [...original.slips, ...original.slips] }));
  assert.throws(() => bind(o, { ...original, acts: original.acts.slice(1) }));
});
test("Late feedback spends the daily budget at receipt and stacks with separate decay at recall", () => {
  const o = opening();
  o.requester.through = 4;
  const history = bind(o, practice(o, 9, "neutral"));
  // A deferred check and the next immediate check finish together. The
  // first loss exhausts day 6, even though the second result is positive.
  assert.deepEqual(
    history.slips.filter((s) => s.role === "requester").map((s) => [s.file, s.day, s.usable]),
    [
      [2, 6, false],
      [3, 6, true],
      [4, 7, false],
    ],
  );
  const late = history.lessons.filter((l) => l.late);
  assert.deepEqual(
    late.map((l) => [l.id, l.day, l.delta]),
    [
      ["requester/2", 6, -0.05],
      ["requester/4", 7, -0.05],
    ],
  );
  const next = intake(o, 9, history.lessons)[0];
  assert.equal(next.day, 18);
  // Recall starts at the original 0.6. Both losses retain their own age
  // and the total recalled change can exceed a single day's budget.
  const loss = 0.05 * (2 ** (-12 / 14) + 2 ** (-11 / 14));
  assert.ok(loss > 0.05);
  assert.equal(next.values.verify, Math.round((0.6 - loss) * 1e9) / 1e9);
  assert.equal(recall({ verify: -0.98 }, late, next.context, next.day).verify, -1);
});
test("An intake is an actual decision. A wait creates no partner opportunity", () => {
  const o = opening();
  o.requester.prior = { wait: 1, verify: -1 };
  const acts = intake(o, 1, []);
  assert.equal(acts[0].action, "wait");
  assert.equal(acts.length, 1);
  const saved = structuredClone(o);
  assert.deepEqual(situationAt(o, 1), situationAt(o, 1));
  assert.deepEqual(o, saved);
});

function fixture() {
  const act = (day: number, context: Situation, action: "verify" | "wait"): ScopedAct => ({
    id: "requester/" + day,
    role: "requester",
    day,
    file: day,
    strict: true,
    draw: 0.7,
    explore: false,
    below: false,
    context,
    action,
    values: { wait: action === "wait" ? 0.15 : 0.1, verify: 0.12 },
  });
  const next = act(8, fresh, "verify");
  const choice = act(1, identity, "wait");
  const path: History = {
    acts: [choice, next],
    slips: [{ id: choice.id, role: choice.role, day: 4, file: 1, usable: false }],
    lessons: [lesson],
  };
  const suppressed: History = {
    acts: [structuredClone(choice), act(8, fresh, "wait")],
    slips: structuredClone(path.slips),
    lessons: [],
  };
  const lost = { ...structuredClone(suppressed), slips: [] };
  const score = () => reversal(path, choice, "verify", (c) => (c.suppress ? suppressed : lost));
  return { path, suppressed, lost, score, act, next };
}
test("A new issue can show an isolated reversal only with two matched controls", () => {
  const { score, lost, suppressed } = fixture();
  assert.equal(score().reason, "reversed");
  assert.equal(score().scope, "new");
  lost.acts[1].context = { ...fresh, partner: "other" };
  assert.equal(score().reason, "not isolated");
  lost.acts[1].context = fresh;
  suppressed.acts[0].draw = 0.6;
  assert.equal(score().reason, "not isolated");
  suppressed.acts[0].draw = 0.7;
  suppressed.slips = [];
  assert.equal(score().reason, "not isolated");
});
test("Wrong partner or concern, a return before receipt and an exploratory first choice cannot pass", () => {
  const { path, score, act, next } = fixture();
  next.context = { ...identity, concern: "wrong" };
  assert.equal(score().reason, "no later opportunity");
  next.context = { ...fresh, actor: "other" };
  assert.equal(score().reason, "no later opportunity");
  next.context = fresh;
  path.acts.splice(1, 0, act(4, identity, "verify"));
  assert.equal(score().reason, "already returned");
  path.acts[1] = { ...act(6, identity, "verify"), explore: true };
  assert.equal(score().reason, "exploration unavailable");
  assert.equal(score().scope, "same");
});
