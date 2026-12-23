import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "node:test";
import v3 from "../../benchmarks/learning-emergence-v3.control.json";
import v4 from "../../benchmarks/learning-emergence-v4.json";
import control from "../../benchmarks/learning-emergence-v4.control.json";
import resultTable from "../../benchmarks/learning-emergence-v4.paired.json";
import { descriptor } from "../../scripts/dirichlet-registration";
import { playDirichlet, posterior } from "../../lib/rehearsal/dirichlet-play";
import { scanDirichlet } from "../../lib/rehearsal/dirichlet-scan";
import { compareCell, scoreDirichlet } from "../../lib/rehearsal/dirichlet-score";
import { coverage } from "../../lib/rehearsal/emergence-scan";
import { scanOutcomes } from "../../lib/rehearsal/outcome-control";
import { fingerprint } from "../../lib/rehearsal/emergence-opening";
import { calendars, learningFixture } from "../../lib/rehearsal/learning-fixture";
import { appointment, experience, keyOf, type Owner, type Performance } from "../../lib/rehearsal/route-experience";
import { cells, type Input } from "../../lib/rehearsal/route-fixture";
import { world } from "../../lib/rehearsal/route-play";

const left: Owner = { actor: "A", partner: "B", concern: "time", kind: "home", role: "initiator" };
const right: Owner = { actor: "B", partner: "A", concern: "date", kind: "home", role: "responder" };
const act = (p: Owner, day: number, move: Performance["move"]): Performance =>
  ({ ...p, day, move, intensity: 100, committed: false });
const close = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-8, `${a} differs from ${b}`);

test("each legal move starts with one count and repeated choices earn a stronger prior", () => {
  const book = experience(false);
  for (const kind of ["home", "research"] as const) {
    const owner = { ...left, kind };
    const moves = kind === "home" ? ["ask", "offer", "plan", "pursue", "pause"]
      : ["ask", "offer", "test", "challenge", "pause"];
    for (let day = 1; day <= 10; day++) book.record(act(owner, day, "ask"));
    for (const n of [0, 1, 10]) {
      const { ranks, history, evidence } = posterior(book, owner, n + 1);
      assert.deepEqual(ranks.map(x => x.move), moves);
      assert.equal(history.length, n);
      assert.equal(evidence.length, 0);
      close(ranks.reduce((s,x) => s + x.before, 0), 1);
      for (const r of ranks) {
        assert.equal(r.before, (r.move === "ask" ? n + 1 : 1) / (n + 5));
        close(r.after, r.before);
      }
      close(ranks[0].before - ranks[1].before, n / (n + 5));
    }
  }
  assert.throws(() => book.record(act(left, 1, "plan")), /Invalid witnessed/);
  assert.throws(() => book.record(act(left, 11, "challenge")), /Invalid witnessed/);
});

test("a past performance and a later consequence each enter only after their own day and only in scope", () => {
  const book = experience(true);
  const answer = act(right, 1, "offer"), renewed = act(left, 3, "ask");
  book.record(answer);
  book.record(renewed);
  book.observe(answer, renewed);
  const offer = (day: number) => posterior(book, right, day).ranks.find(r => r.move === "offer")!;
  assert.equal(offer(1).before, 1 / 5);
  assert.equal(offer(2).before, 2 / 6);
  assert.equal(posterior(book, right, 3).evidence.length, 0);
  close(offer(3).after, 2 / 6);
  close(offer(4).after, 2 / 6 - 0.2);
  assert.equal(posterior(book, right, 4).evidence[0].outcome, "vague");
  close(offer(32).after, 2 / 6 - 0.2);
  close(offer(33).after, 2 / 6);
  const others: Owner[] = [{ ...right, actor: "C" }, { ...right, partner: "C" },
    { ...right, concern: "work" }, { ...right, role: "initiator" }, { ...right, kind: "research" }];
  for (const p of others) {
    const { history, ranks, evidence } = posterior(book, p, 4);
    assert.deepEqual([history, evidence], [[], []]);
    assert.ok(ranks.every(x => x.before === 0.2 && x.after === 0.2));
  }
});

test("outcome adjustments still share the absolute budget across moves and do not change observed counts", () => {
  const book = experience(true);
  const ask = act(left, 1, "ask"), separate = act(right, 1, "pursue");
  const a = act(left, 2, "plan"), b = act(right, 2, "plan");
  for (const p of [ask, separate, a, b]) book.record(p);
  book.observe(ask, separate);
  book.complete(appointment(a,b), [a,b].map(p => ({ ...p, day: 3, act: "attended" as const })));
  assert.deepEqual(book.updates.filter(u => u.source.actor === left.actor).map(u => u.delta), [-0.25, 0.15]);
  const { ranks } = posterior(book, left, 4);
  for (const r of ranks) {
    assert.equal(r.before, (r.move === "ask" || r.move === "plan" ? 2 : 1) / 7);
    close(r.after, r.before + (r.move === "ask" ? -0.25 : r.move === "plan" ? 0.15 : 0));
  }
});

test("strict coverage excludes exact Dirichlet threshold margins and cold ties", () => {
  const gaps = [[], [1], [5,2], [8,2], [13,1,1]].map(counts => {
    const book = experience(false);
    let day = 1;
    const moves = ["ask", "plan", "offer"] as const;
    for (const [i,count] of counts.entries())
      for (let n = 0; n < count; n++) book.record(act(left, day++, moves[i]));
    const scores = posterior(book, left, day).ranks.map(r => r.before).sort((a,b) => b - a);
    const raw = scores[0] - scores[1];
    return { raw, effective: raw };
  });
  assert.deepEqual(coverage(gaps), { total: 5, ties: 1, conflicts: 0, under25: 1, under40: 2, under60: 3 });
});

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

test("v4 changes margins while preserving v3 control behavior and duplicate groups", () => {
  const x = sample();
  const inputs = [x, structuredClone(x), { ...x, delay: cells[1] }];
  const original = structuredClone(inputs);
  const v3 = scanOutcomes(inputs);
  const { summary: v4, runs } = scanDirichlet(inputs);
  assert.deepEqual(inputs, original);
  assert.equal(v4.v3Controls, v3.controls);
  assert.equal(v4.mode, "control-only");
  assert.equal(v4.datedThreads, 2);
  assert.deepEqual(v4.rows.map(r => r.group), [1, 1, 2]);
  assert.equal(v4.histories, v3.histories);
  assert.equal(v4.sequences, v3.sequences);
  for (const key of ["starts", "answers"] as const) {
    assert.equal(v4[key].cold, v3[key].cold);
    assert.equal(v4[key].gross.total, v3[key].gross.total);
    assert.equal(v4[key].supported.total, v3[key].supported.total);
  }
  assert.equal(v3.starts.minPositiveSupported, 0.5);
  close(v4.starts.minPositiveSupported!, 1 / 6);
  assert.equal(v3.eligible, false);
  assert.equal(v4.eligible, true);
  for (const { off } of runs) {
    assert.deepEqual(off.updates, []);
    for (const c of off.choices) assert.deepEqual(c.before, c.ranked);
  }
});

test("the published v4 artifacts bind the registration, original controls and paired diagnostics", () => {
  assert.deepEqual(descriptor(), v4);
  assert.equal(control.v3Controls, v3.controls);
  assert.equal(control.v3Controls, v4.v3Controls);
  assert.equal(resultTable.controls, control.controls);
  assert.equal(resultTable.digest, fingerprint(resultTable.cells));
  assert.deepEqual(control.rows.map(r => r.group), resultTable.cells.map(c => c.group));
  assert.equal(resultTable.n, control.datedThreads);
  assert.equal(resultTable.needed, Math.ceil(0.7 * resultTable.n));
  assert.equal(resultTable.passed, resultTable.groups.filter(g => g.pass).length);
  assert.equal(resultTable.pass, resultTable.passed >= resultTable.needed);
});

test("the CLI rejects bad flags and unmatched input without printing private data", () => {
  const marker = "private-rehearsal-marker";
  for (const args of [["score", "--force"], ["scan", "--json"], ["score", "--json"]]) {
    const p = spawnSync(process.execPath, ["--import", "tsx", "scripts/dirichlet-benchmark.ts", ...args],
      { input: JSON.stringify({ private: marker }), encoding: "utf8" });
    assert.equal(p.status, 2);
    assert.equal(p.stdout, "");
    assert.match(p.stderr, /No result/);
    assert.ok(!p.stderr.includes(marker));
  }
});

test("closed gates prevent scoring and duplicate histories do not multiply votes", () => {
  const input = sample();
  const scan = scanDirichlet([input, structuredClone(input), { ...input, delay: cells[1] }]);
  const score = scoreDirichlet(scan);
  assert.deepEqual(score.groups.map(g => [g.calendars, g.split]), [[2, false], [1, false]]);
  assert.equal(score.n, 2);
  assert.equal(score.needed, 2);
  assert.throws(() => compareCell(scan.runs[0].w, playDirichlet(scan.runs[0].w, true)), /unrated control/);
  assert.throws(() => scoreDirichlet({ ...scan, runs: scan.runs.slice(1) }), /Closed control/);
  const { summary } = scan;
  assert.throws(() => scoreDirichlet({ ...scan, summary: { ...summary, eligible: false } }), /Closed control/);
  const rows = summary.rows.map(row => ({ ...row, under40: 0 }));
  assert.throws(() => scoreDirichlet({ ...scan, summary: { ...summary, rows } }), /Closed control/);
});

test("even a change that survives both causal checks earns no point on a tied score", () => {
  const w = world(sample());
  w.openings = w.openings.filter(x => x.frame.kind === "home");
  w.openings[0].frame.policy.other.outlook = "strained";
  w.seed.actors.find(a => a.id === "Ari")!.concerns[0].intensity = 100;
  w.seed.actors.find(a => a.id === "Lou")!.concerns.find(c => c.id === "mine")!.intensity = 1;
  for (const s of w.steps) if (s.actor === "Lou") s.stress = 55;
  const off = playDirichlet(w, false), on = playDirichlet(w, true);
  const result = compareCell(w, off);
  // Three postponements erase a 3/8 lead. The contextual fallback breaks a five-way tie.
  const changed = on.choices.find(c => c.act.day === 8 && c.act.actor === "Ari")!;
  assert.deepEqual([...new Set(Object.values(changed.ranked))], [0.125]);
  assert.equal(changed.act.move, "pursue");
  assert.equal(result.changed, true);
  assert.equal(result.tie, true);
  assert.equal(result.strict, false);
  assert.equal(result.pass, false);
  assert.equal(result.traces.length, 1);
  const [trace] = result.traces;
  assert.deepEqual([trace.receiptDay, trace.from, trace.to, trace.outcome], [1, "ask", "pursue", "postponed"]);
  const lesson = on.updates.find(u => u.day === trace.receiptDay && u.source.actor === "Ari")!;
  const isolated = playDirichlet(w, true, { ignoreAt: keyOf(changed.act) });
  const minus = playDirichlet(w, true, { omit: keyOf(lesson.source) });
  for (const replay of [isolated, minus]) {
    assert.deepEqual(replay.acts, off.acts);
    assert.deepEqual(replay.receipts, off.receipts);
    assert.deepEqual(replay.acts.filter(a => a.day < 8), on.acts.filter(a => a.day < 8));
  }
  assert.equal(minus.updates[0].delta, 0);
  assert.equal(isolated.updates[0].delta, -0.125);
});
