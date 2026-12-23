import assert from "node:assert/strict";
import { test } from "node:test";
import { calendars, learningFixture } from "../../lib/rehearsal/learning-fixture";
import { cells, type Input } from "../../lib/rehearsal/route-fixture";
import { playRoutes, world, scope, type World } from "../../lib/rehearsal/route-play";
import { control, histories, scanRoutes } from "../../lib/rehearsal/route-scan";
import { scoreCell, scoreRoutes } from "../../lib/rehearsal/route-score";
import { extraReplies } from "../../lib/rehearsal/route-local";
import { priors } from "../../lib/rehearsal/route-policy";
import { fingerprint } from "../../lib/rehearsal/emergence-opening";
import report from "../../benchmarks/learning-emergence-v2.control.json";
import paired from "../../benchmarks/learning-emergence-v2.paired.json";

// All behavioral tests use fictional actors. Construct a fresh engine agenda
// with two own concerns for Lou. No private test material or clock needed.
function sample(): Input {
  const seed = learningFixture(calendars[0]);
  seed.exposures = [];
  seed.directorBeats = [];
  seed.actors = seed.actors.slice(0, 3);
  const [lou, , ari] = seed.actors;
  ari.concerns.length = 1;
  lou.concerns.push({ ...ari.concerns[0], id: "mine", intensity: 65 });
  const [peer, home] = seed.relationships!.frames;
  peer.policy.hub.knowledge = "knows";
  home.policy.other.outlook = "open";
  return { seed, delay: cells[0], objectives: [["safety", "independent"], ["mine", "date"],
    ["time", "date"], ["method", "method"]] };
}
function scene(kind: "home" | "research") {
  const w = world(sample());
  w.openings = w.openings.filter(x => x.frame.kind === kind);
  return w;
}
const step = (w: World, actor: string, day: number) =>
  w.steps.find(x => x.actor === actor && x.day === day)!;

test("each side ranks just its five legal moves, with unlearned leads of one eighth", () => {
  for (const { policy, kind } of sample().seed.relationships!.frames) {
    for (const role of ["initiator", "responder"] as const) {
      const sides = priors({ kind, role, strained: false, final: false, distracted: false,
        side: role === "initiator" ? policy.other : policy.hub });
      assert.deepEqual(sides.map(x => x.move), kind === "research" ?
        ["ask","offer","test","challenge","pause"] : ["ask","offer","plan","pursue","pause"]);
      assert.deepEqual(sides.map(x => x.score).sort(), [0.125, 0.125, 0.125, 0.25, 0.375]);
    }
  }
});

test("control scan does not score a receipt, use same-day evidence or double-count duplicate histories", () => {
  const x = sample();
  const scan = scanRoutes([x, structuredClone(x)]);
  assert.deepEqual(scan.summary.rows.map(r => r.group), [1, 1]);
  assert.ok(scan.summary.eligible);
  assert.equal(scan.summary.totalsAcrossCalendars.answers.total, 0);
  assert.ok(scan.runs.every(r => !r.off.credits.length && r.off.receipts.length > 0));
  assert.equal(scoreRoutes(scan).n, 1);
  const delayed = world(x);
  const off = control(delayed).off;
  const before = histories(delayed, off);
  step(delayed, "Lou", 20).cue = learningFixture(calendars[0]).exposures[0].cues[0];
  const later = histories(delayed, off);
  assert.notEqual(before.full, later.full);
  assert.equal(before.dated, later.dated);
  const held = sample();
  for (const f of held.seed.relationships!.frames)
    held.seed.intentPolicy!.moves.push({ actor: f.other, concern: f.concern, tactic: "pause" });
  const blocked = scanRoutes([held]);
  assert.equal(blocked.summary.eligible, false);
  assert.throws(() => scoreRoutes(blocked));
});

test("an observed question moves its recipient's response preference only on a later day", () => {
  const w = scene("home");
  w.openings[0].frame.policy.other.outlook = "guarded";
  const off = playRoutes(w, false), on = playRoutes(w, true);
  const replies = on.choices.filter(c => c.act.role === "responder");
  assert.deepEqual(replies.map(c => c.evidence.length), [0, 0, 1, 2]);
  assert.deepEqual(replies.map(c => c.act.move), ["plan", "plan", "plan", "offer"]);
  assert.equal(replies[3].act.concern, "mine");
  assert.equal(step(w, "Lou", 8).goal?.concern, "safety");
  const score = scoreCell(w, off);
  assert.ok(score.responder && !score.initiator && !score.pass);
  assert.deepEqual(extraReplies(w, off), []);
  const c = replies[3];
  for (const e of c.evidence) {
    const minus = playRoutes(w, true, { omitSource: e.source.id });
    assert.deepEqual(minus.receipts.slice(0, -1), on.receipts.slice(0, -1));
    assert.equal(minus.receipts.at(-1)?.signal, "plan");
    assert.equal(on.receipts.at(-1)?.signal, "offer");
    assert.equal(minus.acts.at(-1)!.move, "plan");
  }
  assert.deepEqual(playRoutes(w, true, { ignoreAt: c.act.id }).acts, off.acts);
});

test("an unanswered counterquestion earns one weak receipt and no access to a partner's reason", () => {
  const w = scene("research");
  w.openings[0].frame.policy.other.behavior = "challenge";
  step(w, "Zed", 2).stress = 55;
  const on = playRoutes(w, true);
  const quiet = on.credits.filter(c => c.signal === "silence");
  assert.equal(quiet.length, 1);
  const c = quiet[0];
  assert.equal(c.source.move, "ask");
  assert.equal(c.source.actor, "Lou");
  assert.equal(c.source.role, "responder");
  assert.equal(c.confidence, 0.25);
  assert.ok(c.delta < 0 && c.day === 2 && !c.witness && !on.acts.some(a => a.day === 2));
  assert.equal(on.receipts.filter(r => r.source.id === c.source.id).length, 1);
  const next = on.choices.find(x => x.act.day === 4 && x.act.actor === "Lou")!;
  assert.deepEqual(next.evidence.map(e => e.signal), ["silence"]);
  assert.ok(next.ranked[0].score < Math.max(...next.before.map(x => x.score)));
  assert.ok(!JSON.stringify(next.evidence).includes("stress"));
});

test("an ineligible invitation, a private hold, a closed thread and horizon are not silence", () => {
  const w = scene("home");
  for (const day of [2,4,8]) step(w, "Ari", day).stress = 60;
  assert.deepEqual(playRoutes(w, true).credits.map(c => c.signal), ["plan"]);
  w.openings[0].day = 30;
  assert.deepEqual(playRoutes(w, true).credits.map(c => c.signal), ["plan"]);
  w.seed.intentPolicy!.moves.push({ actor: "Lou", concern: "mine", tactic: "pause" });
  assert.equal(playRoutes(w, true).acts.length, 0);
  const gone = scene("home");
  Object.assign(gone.openings[0].frame.policy.other, { behavior: "pursue", knowledge: "knows" });
  const ended = playRoutes(gone, true);
  assert.deepEqual(ended.acts.map(a => a.move), ["pursue"]);
  assert.equal(ended.receipts.length, 0);
  const faded = scene("home");
  faded.seed.actors[0].concerns[1].fade = 100;
  assert.equal(playRoutes(faded, true).acts.length, 2);
});

test("fresh cue or changed priority prevents reusing a lesson, with no extra appointment", () => {
  const w = scene("home");
  step(w, "Ari", 2).cue = learningFixture(calendars[0]).exposures[0].cues[0];
  const a = playRoutes(w, true);
  assert.equal(a.choices[2].eligible, false);
  assert.deepEqual(a.acts.map(x => x.move), ["ask", "plan", "plan", "plan"]);
  step(w, "Ari", 1).goal!.concern = "elsewhere";
  assert.deepEqual(playRoutes(w, true).choices, []);
});

test("two separate relationships share only same-day attention and never exchange credits", () => {
  const input = sample();
  input.seed.relationships!.frames[0].policy.hub.knowledge = "conceals";
  const w = world(input);
  const on = playRoutes(w, true);
  const evening = on.choices.find(c => c.act.day === 1 && c.act.kind === "home" && c.act.role === "responder")!;
  assert.equal(evening.act.move, "pause");
  for (const c of on.choices) for (const e of c.evidence) {
    assert.equal(scope(c.act), scope(e.source));
    assert.ok(e.day < c.act.day);
  }
  for (const owner of new Set(on.credits.map(c => scope(c.source)))) {
    const amounts = on.credits.filter(c => scope(c.source) === owner).map(c => Math.abs(c.delta));
    assert.ok(Math.max(...amounts) <= 0.25 && amounts.reduce((a,b) => a+b) <= 0.4 + 1e-9);
  }
  w.seed.withoutCarry = true;
  const separate = playRoutes(w, true);
  assert.equal(separate.acts.find(a => a.id === evening.act.id)?.move, "plan");
  w.seed.withoutCarry = false;
  w.openings.find(x => x.frame.kind === "home")!.day = 3;
  assert.equal(playRoutes(w, true).acts.find(a => a.kind === "home" && a.role === "responder")?.move, "plan");
});

test("the two replays distinguish new contact from a changed, matched evening", () => {
  const w = scene("home");
  const off = playRoutes(w, false);
  const result = scoreCell(w, off);
  assert.ok(result.initiator && result.contact && !result.pass && !result.responder);
  const extra = extraReplies(w, off);
  assert.equal(extra.length, 1);
  assert.deepEqual(extra[0].observations.map(o => o.day), [2,4]);
  // Positive synthetic control. A day-two deferral keeps both branches open.
  w.seed.actors[0].concerns[1].intensity = 100;
  step(w, "Lou", 2).stress = 55;
  const proof = scoreCell(w, playRoutes(w, false));
  assert.ok(proof.pass && proof.traces.some(t => t.day === 2 && t.strict && t.evening));
});

test("a tied change of approach is observable but excluded from strict results", () => {
  const w = scene("research");
  const s = scoreCell(w, playRoutes(w, false));
  assert.ok(s.ties && !s.strict && !s.pass);
});

test("committed public reports agree on control fingerprint, grouping and conservative verdict", () => {
  assert.equal(paired.controls, report.controls);
  assert.equal(paired.digest, fingerprint(paired.cells));
  assert.equal(paired.n, new Set(report.rows.map(x => x.group)).size);
  assert.equal(paired.needed, Math.ceil(0.7 * paired.n));
  for (const g of paired.groups) {
    const members = paired.cells.filter(c => c.group === g.group);
    assert.equal(members.length, g.calendars);
    assert.equal(g.pass, members.every(c => c.pass));
  }
  assert.equal(paired.passed, paired.groups.filter(g => g.pass).length);
  assert.equal(paired.pass, paired.passed >= paired.needed);
});
