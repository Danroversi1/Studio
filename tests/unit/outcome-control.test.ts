import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { fingerprint, protocol } from "../../lib/rehearsal/emergence-opening";
import { calendars, learningFixture } from "../../lib/rehearsal/learning-fixture";
import { outcomeControl, scanOutcomes } from "../../lib/rehearsal/outcome-control";
import { appointment, consequence, experience, keyOf, settlement,
  type Attendance, type Owner, type Performance } from "../../lib/rehearsal/route-experience";
import { cells, type Input } from "../../lib/rehearsal/route-fixture";
import { world } from "../../lib/rehearsal/route-play";
import v2 from "../../benchmarks/learning-emergence-v2.json";
import v3 from "../../benchmarks/learning-emergence-v3.json";

const left: Owner = { actor: "A", partner: "B", concern: "a", kind: "home", role: "initiator" };
const right: Owner = { actor: "B", partner: "A", concern: "b", kind: "home", role: "responder" };
function act(owner: Owner, day: number, move: Performance["move"]): Performance {
  return { ...owner, day, move, intensity: 100, committed: false };
}
function book(day = 1) {
  const a = act(left, day, "plan"), b = act(right, day, "plan");
  const arrivals: Attendance[] = [a,b].map(({ actor, partner, concern }) =>
    ({ day: day + 1, actor, partner, concern, act: "attended" }));
  return { a, b, date: appointment(a,b), arrivals };
}

test("only earlier witnessed days in the exact scope supply a prior", () => {
  const x = experience(false);
  x.record(act(left, 1, "ask"));
  x.record(act(left, 2, "plan"));
  x.record(act(left, 3, "ask"));
  assert.ok(x.scores(left, 1).ranks.every(r => !r.before && !r.after));
  const before = (day: number) => x.scores(left, day).ranks.find(r => r.move === "ask")!.before;
  assert.deepEqual([1,2,3,4].map(before), [0, 1/2, 1/3, 2/4]);
  for (const other of [right, { ...left, partner: "C" }, { ...left, concern: "another" },
    { ...left, role: "responder" as const }, { ...left, kind: "research" as const }])
    assert.deepEqual(x.scores(other, 5).history, []);
  assert.throws(() => x.record(act(left, 3, "offer")), /Invalid witnessed/);
  assert.throws(() => x.record(act(left, 4, "challenge")), /Invalid witnessed/);
  assert.throws(() => x.record(act({ ...left, kind: "research" }, 4, "plan")), /Invalid witnessed/);
});

test("a concrete offer is unscored until both attend on the reserved evening", () => {
  const { a, b, date, arrivals } = book();
  assert.equal(consequence(act(left,1,"ask"), "plan"), undefined);
  for (const learn of [false,true]) {
    const x = experience(learn);
    x.record(a);
    x.record(b);
    x.observe(a,b);
    x.complete(date, [arrivals[0]]);
    assert.deepEqual(x.receipts, []);
    x.complete(date, arrivals);
    assert.equal(x.receipts.length, 2);
    assert.equal(x.updates.length, learn ? 2 : 0);
    for (const p of [a,b]) {
      assert.deepEqual(x.scores(p, date.due).evidence, []);
      const later = x.scores(p, date.due + 1);
      assert.deepEqual(later.evidence, [{ day: date.due, source: p, outcome: "together" }]);
      assert.equal(later.ranks.find(r => r.move === "plan")!.after, learn ? 0.75 : 0.5);
    }
    assert.throws(() => x.complete(date, arrivals), /Invalid receipt/);
  }
});

test("missing or mismatched attendance never settles a plan and contradictory evidence fails closed", () => {
  const { a, b, date, arrivals: [first,second] } = book(6);
  assert.throws(() => appointment(a, { ...b, day: 7 }), /reciprocal/);
  assert.throws(() => appointment(a, { ...b, move: "offer" }), /reciprocal/);
  assert.throws(() => settlement({ ...date, due: 8 }, []), /Changed appointment/);
  for (const change of [{ day: 6 }, { day: 8 }, { concern: "other" }, { partner: "C" }]) {
    assert.equal(settlement(date, [first, { ...second, ...change }]), undefined);
    assert.equal(settlement(date, [first, { ...second, ...change, act: "cancelled" }]), undefined);
  }
  const cancelled: Attendance = { ...second, act: "cancelled" };
  assert.throws(() => settlement(date, [first, second, cancelled]), /Ambiguous attendance/);
  const x = experience(true);
  x.record(a);
  x.record(b);
  assert.deepEqual(x.complete(date, [cancelled]).map(u => [u.outcome, u.delta]),
    [["broken",-0.25], ["broken",-0.25]]);
});

test("a vague answer and a later renewed question are independently observed setbacks", () => {
  const a = act(left, 1, "ask"), b = act(right, 1, "offer"), next = act(left, 2, "ask");
  const x = experience(true);
  for (const p of [a,b,next]) x.record(p);
  assert.equal(x.observe(a,b)?.delta, -0.2);
  assert.throws(() => x.observe(b,a), /Unlinked reply/);
  assert.throws(() => x.observe(b, { ...next }), /Unlinked reply/);
  assert.equal(x.observe(b,next)?.delta, -0.2);
  assert.deepEqual(x.receipts.map(r => [r.day,r.outcome]), [[1,"vague"],[2,"vague"]]);
  assert.deepEqual(x.scores(right, 2).evidence, []);
  assert.equal(x.scores(right, 3).evidence[0].source, b);
  assert.equal(consequence(act(right,1,"ask"), "ask"), "renewed");
  assert.equal(consequence(act({ ...right, kind: "research" },1,"ask"), "test"), undefined);
  assert.equal(consequence(act({ ...left, kind: "research" },1,"ask"), "test"), "test-named");
});

test("silence requires an earlier open response and omission preserves the receipt", () => {
  const response = act(right, 4, "ask");
  const omitted = experience(true, keyOf(response)), on = experience(true);
  for (const x of [on, omitted]) {
    x.record(response);
    assert.throws(() => x.silence(response, 4), /No open reply/);
    assert.throws(() => x.silence(act(right,3,"pause"), 4), /No open reply/);
    assert.throws(() => x.silence(act(left,3,"ask"), 4), /No open reply/);
    x.silence(response, 5);
    assert.throws(() => x.silence(response, 6), /Invalid receipt/);
  }
  assert.deepEqual(on.receipts, omitted.receipts);
  assert.equal(on.updates[0].delta, -0.0625);
  assert.equal(omitted.updates[0].delta, 0);
});

test("the 30-day absolute budget combines signs and partners but separates actors and concerns", () => {
  const x = experience(true);
  const { a, b, date, arrivals } = book();
  x.record(a);
  x.record(b);
  x.complete(date, arrivals);
  const apart = (day: number, partner: string, concern = left.concern) => {
    const source = act({ ...left, concern, partner }, day, "ask");
    const reply = act({ ...right, actor: partner }, day, "pursue");
    x.record(source);
    x.record(reply);
    return x.observe(source, reply)!.delta;
  };
  assert.deepEqual(x.updates.map(u => u.delta), [0.25, 0.25]);
  assert.equal(apart(3, "C"), -0.15);
  assert.equal(apart(4, "B"), 0);
  assert.equal(apart(5, "C", "separate"), -0.25);
  assert.equal(apart(31, "B"), 0);
  assert.equal(apart(32, "B"), -0.25);
  const old = x.scores(left, 33).ranks.find(r => r.move === "plan")!;
  assert.ok(old.before > 0);
  assert.equal(old.after, old.before);
});

// The synthetic fixture supplies real engine agendas without a private input.
function sample(): Input {
  const seed = learningFixture(calendars[0]);
  seed.exposures = [];
  seed.directorBeats = [];
  seed.actors = seed.actors.slice(0,3);
  const [lou,,ari] = seed.actors;
  ari.concerns.length = 1;
  lou.concerns.push({ ...ari.concerns[0], id: "mine", intensity: 65 });
  seed.relationships!.frames[0].policy.hub.knowledge = "knows";
  return { seed, delay: cells[0], objectives: [["safety","independent"],["mine","date"],
    ["time","date"],["method","method"]] };
}

test("cold ties and repeated witnessed tactics stay outside the gate across duplicate calendars", () => {
  const x = sample();
  const r = scanOutcomes([x, structuredClone(x), { ...x, delay: cells[1] }]);
  assert.equal(r.calendars, 3);
  assert.equal(r.datedThreads, 2);
  assert.deepEqual(r.rows.map(c => c.group), [1,1,2]);
  assert.equal(r.mode, "control-only");
  assert.equal(r.eligible, false);
  assert.equal(r.starts.cold, r.starts.gross.ties);
  assert.equal(r.answers.cold, r.answers.gross.ties);
  assert.equal(r.starts.minPositiveSupported, 0.5);
  assert.ok(r.starts.supported.under60 > 0);
  assert.equal(r.starts.supported.under40, 0);
  assert.equal(r.answers.supported.under40, 0);
  assert.equal(r.receipts.together, undefined);
  assert.equal(r.receipts.broken, undefined);
});

test("unrelated later cues cannot change earlier choices, and ambiguous objectives fail closed", () => {
  const w = world(sample());
  const control = outcomeControl(w);
  w.steps.find(s => s.day === 29)!.cue = learningFixture(calendars[0]).exposures[0].cues[0];
  const other = outcomeControl(w);
  assert.notEqual(other.full, control.full);
  assert.equal(other.dated, control.dated);
  assert.deepEqual(other.choices, control.choices);
  w.seed.actors[0].concerns.push({ ...w.seed.actors[0].concerns[1], id: "duplicate" });
  w.objectives.push(["duplicate", "date"]);
  assert.throws(() => outcomeControl(w), /Ambiguous route/);
});

test("registration binds v2, the v3 protocol and both frozen source files", () => {
  const { sha256, ...descriptor } = v3;
  const sources = ["benchmarks/learning-emergence-v3.md", "lib/rehearsal/route-experience.ts",
    "lib/rehearsal/outcome-control.ts"];
  assert.equal(sha256, "0f363019eb2cfaee95fd69a74c6a2c0401752bba748cc93d84080315de304627");
  assert.equal(v3.parent, v2.sha256);
  assert.equal(fingerprint(descriptor), sha256);
  assert.equal(v3.source, fingerprint(sources.map(file => [file, readFileSync(file,"utf8").replace(/\r\n/g, "\n")])));
});

test("control and fingerprint commands reject changed or malformed inputs without echoing them", () => {
  const bad = JSON.stringify({ protocol, source: "PRIVATE_TEST_MARKER" });
  for (const [file, ...args] of [["outcome-control"], ["outcome-control", "--json"],
    ["outcome-control", "--score"], ["outcome-fingerprint"]]) {
    const result = spawnSync(process.execPath, ["--import", "tsx", "scripts/" + file + ".ts", ...args],
      { input: args[0] === "--json" ? bad.slice(0,-1) : bad, encoding: "utf8", timeout: 20000 });
    assert.equal(result.status, 2);
    assert.equal(result.stdout, "");
    assert.doesNotMatch(result.stderr, /PRIVATE_TEST_MARKER/);
  }
});
