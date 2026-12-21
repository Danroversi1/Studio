import assert from "node:assert/strict";
import test from "node:test";
import { compareLearning } from "../../lib/rehearsal/learning";
import {
  capacity,
  practice,
  recordDraw,
  sampleSize,
  type Act,
  type Participant,
  type Practice,
} from "../../lib/rehearsal/report-practice";

function fixture(): Practice {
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
const draws = (a: Act) => [a.id, a.day, a.draw, a.explore];

test("A participant can only use their own receipt strictly after its arrival", () => {
  const o = fixture();
  const full = practice(o, 1, "neutral");
  assert.deepEqual(
    full.acts.filter((a) => a.file === 2).map((a) => [a.role, a.day]),
    [
      ["requester", 2],
      ["partner", 3],
    ],
  );
  assert.deepEqual(
    full.slips.filter((s) => s.file === 2).map((s) => [s.role, s.day]),
    [
      ["partner", 4],
      ["requester", 5],
    ],
  );
  for (const credit of full.credits.filter((c) => c.file === 2)) {
    const values = (day: number) => full.acts.find((a) => a.role === credit.role && a.day === day)!.values;
    assert.equal(values(credit.day)[credit.action], credit.before);
    assert.equal(values(credit.day + 1)[credit.action], credit.after);
    assert.notEqual(credit.before, credit.after);
  }
  assert.deepEqual(Object.keys(full.slips[0]).sort(), ["day", "file", "id", "role", "usable"]);
  assert.doesNotMatch(JSON.stringify(full.slips), /private-|prior|draw|action/);
  // A different internal ranking with identical actions is invisible to the peer.
  o.partner.prior.verify = 0.95;
  const altered = practice(o, 1, "neutral");
  assert.deepEqual(altered.slips, full.slips);
  const requester = (a: Act) => a.role === "requester";
  assert.deepEqual(altered.acts.filter(requester), full.acts.filter(requester));
});

test("Suppressing one lesson leaves delivery intact; losing that slip preserves the partner's copy", () => {
  const o = fixture();
  const id = "requester/2";
  const full = practice(o, 1, "neutral");
  const suppressed = practice(o, 1, "neutral", { suppress: id });
  const missing = practice(o, 1, "neutral", { undelivered: id });
  assert.deepEqual(suppressed.slips, full.slips);
  assert.deepEqual(
    missing.slips,
    full.slips.filter((s) => s.id !== id),
  );
  assert.ok(missing.credits.some((c) => c.id === "partner/2"));
  assert.ok(full.credits.some((c) => c.id === id));
  assert.ok(!suppressed.credits.some((c) => c.id === id));
  assert.deepEqual(missing.credits, suppressed.credits);
  assert.deepEqual(missing.acts, suppressed.acts);
  assert.deepEqual(
    full.acts.filter((a) => a.day <= 5),
    missing.acts.filter((a) => a.day <= 5),
  );
  assert.notDeepEqual(full.acts, missing.acts);
  assert.deepEqual(full.acts.map(draws), missing.acts.map(draws));
  const off = practice(o, 1, "neutral", { off: true });
  assert.deepEqual(off.credits, []);
  assert.deepEqual(off.slips, full.slips);
  assert.deepEqual(off.acts.map(draws), full.acts.map(draws));
  for (const act of off.acts) assert.deepEqual(act.values, o[act.role].prior);
});

test("The calendar and exploration streams are independent and replay does not mutate the opening", () => {
  const o = fixture(),
    before = structuredClone(o);
  const run = (i: number) => practice(o, i, "neutral", { off: true });
  const base = run(1),
    nextCalendar = run(65),
    nextPolicy = run(2);
  assert.deepEqual(base.acts.map(draws), nextCalendar.acts.map(draws));
  assert.notDeepEqual(base.slips, nextCalendar.slips);
  assert.deepEqual(base.slips, nextPolicy.slips);
  assert.notDeepEqual(base.acts.map(draws), nextPolicy.acts.map(draws));
  for (const slip of nextCalendar.slips)
    assert.equal(slip.usable, recordDraw(o.report, 1, slip.file, "check", false) < 0.5);
  assert.deepEqual(run(1), base);
  assert.deepEqual(o, before);
  for (const bad of [-1, 1.5, sampleSize]) assert.throws(() => run(bad), /Bad practice cell/);
  assert.throws(() => practice({ ...o, partner: o.requester }, 0, "neutral"), /Bad practice cell/);
});

test("Waiting, pressing and a late partner expose only the selected document window", () => {
  const o = fixture();
  o.requester.prior = { wait: 0.8, verify: -0.5 };
  const alone = practice(o, 1, "late", { off: true });
  assert.ok(alone.slips.length);
  for (const s of alone.slips) {
    assert.equal(s.role, "requester");
    assert.equal(s.day, s.file + 3);
    assert.equal(s.usable, recordDraw(o.report, 0, s.file, "bulletin", true) < 0.75);
  }
  o.requester.prior.confront = 0.95;
  o.partner.prior = { wait: 0.8, verify: -0.5 };
  const delayed = practice(o, 1, "early", { off: true });
  assert.ok(delayed.slips.some((s) => s.role === "partner"));
  for (const s of delayed.slips) {
    assert.equal(s.day, s.file + (s.role === "partner" ? 3 : 4));
    assert.equal(s.usable, recordDraw(o.report, 0, s.file, "citation", true) < 0.25);
  }
});

test("Same-day reversals consume the same 0.05 budget as the attributed learning engine", () => {
  const o = fixture(),
    path = practice(o, 3, "neutral");
  // With this synthetic seed an explored delay and a later immediate check finish together.
  const both = path.credits.filter((c) => c.day === 17 && c.role === "requester");
  assert.equal(both.length, 2);
  assert.ok(both[0].delta > 0 && both[1].delta < 0);
  assert.ok(Math.abs(Math.abs(both[0].delta) + Math.abs(both[1].delta) - 0.05) < 1e-9);
  assert.ok(path.acts.some((a) => a.explore && a.below && a.strict));
  const observations = path.slips.map((s, i) => ({
    id: String(i).padStart(3, "0"),
    day: s.day,
    actor: o[s.role].actor,
    outcome: s.id,
    text: "Filing slip",
  }));
  const { trace } = compareLearning({
    seed: "synthetic",
    probes: [],
    observations,
    policies: [o.requester, o.partner].map((p) => ({ actor: p.actor, situation: p.concern, prior: p.prior })),
    decisions: path.acts.map((a) => ({
      id: a.id,
      actor: o[a.role].actor,
      situation: o[a.role].concern,
      day: a.day,
      action: a.action,
      aims: [{ id: "record", weight: 1 }],
    })),
    witnesses: path.acts.map((a) => ({ decision: a.id, actor: o[a.role].actor, day: a.day })),
    attributions: path.slips.map((s, i) => ({
      decision: s.id,
      observation: observations[i].id,
      basis: "observed",
      cause: "Dated reply",
      confidence: 0.8,
      progress: [{ aim: "record", value: s.usable ? 1 : -1 }],
    })),
  });
  assert.deepEqual(
    trace.filter((l) => l.delta).map((l) => [l.decision, l.day, l.before, l.delta, l.after]),
    path.credits.map((c) => [c.id, c.day, c.before, c.delta, c.after]),
  );
});

test("Archive-only, expiry and a short horizon produce no manufactured outcomes", () => {
  const o = fixture();
  const archive = practice(o, 1, "neutral", { archiveOnly: true });
  assert.deepEqual(
    archive.acts.map((a) => a.id),
    ["requester/2", "partner/2"],
  );
  assert.deepEqual(archive.slips, []);
  assert.deepEqual(archive.credits, []);
  o.partner.through = 2;
  const unavailable = practice(o, 1, "neutral");
  assert.ok(unavailable.acts.every((a) => a.role === "requester"));
  assert.deepEqual(unavailable.slips, []);
  o.partner.through = 3;
  const expired = practice(o, 1, "neutral");
  assert.ok(expired.slips.some((s) => s.role === "partner"));
  assert.ok(expired.credits.every((c) => c.role === "requester"));
  o.end = 5;
  assert.deepEqual(practice(o, 1, "neutral"), { acts: [], slips: [], credits: [] });
  assert.ok(capacity(o).every((r) => r.maxEarlierFiles === 0));
});
