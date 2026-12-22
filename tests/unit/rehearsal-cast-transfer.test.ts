import assert from "node:assert/strict";
import test from "node:test";
import { castDrafts, pairedChecks } from "../../lib/rehearsal/cast-transfer";
import type { Actor, Cue, Goal, Run, Scene, Seed, Step, Tactic } from "../../lib/rehearsal/types";

const date = "2026-01-01";
const concern = (actor: string) => actor + "-concern";
const actor = (id: string): Actor => ({
  id, name: id, role: "supporting", scored: false, stress: 0, restStress: 0,
  happiness: 0, restHappiness: 0, rate: 10, threshold: 60, views: [],
  concerns: [{ id: concern(id), title: id + " private fear", kind: "Fear",
    test: "Obtain an independent check", intensity: 50, fade: 0 }],
});
const cue = (who: string): Cue => ({
  id: "finding", subject: "topic", title: "Finding", reason: "lead", date,
  type: "Report", angle: "evaluation", concern: concern(who), effect: "uncertain",
  stress: 0, happiness: 0,
});
const goal = (who: string, tactic: Tactic): Goal => ({
  concern: concern(who), tactic, kind: "Fear", aim: "Review", intensity: 50, task: "Investigate",
  why: "Private reasoning", test: "An independent check", since: 1, started: 1, initiative: true, partners: [],
});
const step = (actor: string, day: number, extra: Partial<Step> = {}): Step => ({
  actor, day, through: date, happiness: 0, stress: 0, response: "", changed: false,
  burden: 0, crossing: false, shift: 0, ...extra,
});
const request = JSON.stringify(["request", "sender", 1, "finding"]);
function fixture() {
  const seed: Seed = {
    day: 1, today: date, anchor: date, regions: [], actors: [actor("sender"), actor("reader"), actor("other")],
    exposures: ["sender", "reader"].map(actor =>
      ({ actor, day: 1, coverage: true, surveys: [], cues: [cue(actor)], through: date })),
  };
  seed.actors[0].views = [{ partner: "reader", trust: 62 }];
  const seen = (target: string, observer: string, observed: Tactic) => ({
    observer, target, sourceDay: 1, observed, expected: observed, nextExpected: observed, basis: "", update: "",
  });
  const scene: Scene = { left: "sender", right: "reader", day: 1, thread: 0, repeat: false,
    question: "What next?", cause: "",
    readings: [seen("reader", "sender", "press"), seen("sender", "reader", "verify")],
  };
  const path: Run = {
    scenes: [scene, structuredClone(scene)],
    steps: [
      step("sender", 1, { cue: cue("sender"), goal: goal("sender", "verify") }),
      step("reader", 1, { cue: cue("reader"), goal: goal("reader", "press") }),
      step("sender", 3, { dispatch: { request, recipient: "reader", kind: "share", text: "Check?", why: "" } }),
      step("reader", 4, { inbox: [{ request, sender: "sender", sent: 3, text: "A letter", question: "Check?" }] }),
      step("reader", 5, { answer: { request, sender: "sender", kind: "hold", why: "", text: "",
        update: { send: false, basis: [] } } }),
    ],
  };
  return { seed, path };
}

test("Each witnessed day counts once, unsupported actions and reverse ratings stay unknown", () => {
  const { seed, path } = fixture();
  assert.deepEqual(castDrafts(seed, path, 1), [
    { actor: "sender", views: [{ partner: "reader", trust: 62 }],
      leanings: [{ concern: concern("sender"), action: "verify", days: [1], value: 0.5 }] },
    { actor: "reader", views: [], leanings: [{ concern: concern("reader"), action: "confront", days: [1], value: 0.5 }] },
    { actor: "other", views: [], leanings: [] },
  ]);
  path.scenes = [];
  assert.ok(castDrafts(seed, path, 5).every(d => !d.leanings.length));
  assert.throws(() => castDrafts(seed, path, 0), /Invalid/);
});

test("Only a dated decision about a received check suggests a habit, and a tie stays open", () => {
  const { seed, path } = fixture();
  assert.equal(castDrafts(seed, path, 4)[1].habit, undefined);
  assert.deepEqual(castDrafts(seed, path, 5)[1].habit, { value: "check_first", days: [5] });
  path.steps.push(step("reader", 6, { inbox: [{ request: "new", sender: "sender", sent: 5, text: "", question: "" }] }));
  path.steps.push(step("reader", 7, { answer: { kind: "hold", sender: "sender", request: "new",
    text: "", why: "", update: { send: true, basis: [] } } }));
  assert.equal(castDrafts(seed, path, 7)[1].habit, undefined);
  delete path.steps[4].answer!.update;
  assert.equal(castDrafts(seed, path, 7)[1].habit?.value, "update_early");
  path.steps[5].inbox![0].sender = "other";
  assert.equal(castDrafts(seed, path, 7)[1].habit, undefined);
});

test("The paired question requires a witness, review of both sides and matching delivery", () => {
  const { seed, path } = fixture();
  const rows = castDrafts(seed, path, 5);
  const baseline = structuredClone({ seed, path, rows });
  const start = pairedChecks(seed, path, 5, rows);
  assert.equal(start.length, 1);
  assert.ok("on" in start[0] && start[0].on);
  assert.deepEqual(start[0].on, start[0].off);
  assert.doesNotMatch(JSON.stringify(start), /private fear|Private reasoning|Finding|A letter/);
  assert.deepEqual({ seed, path, rows }, baseline);
  assert.deepEqual(pairedChecks(seed, path, 1, rows), []);
  assert.ok("skip" in pairedChecks(seed, path, 5, rows.slice(1))[0]);
  rows[0].views[0].trust = 40;
  assert.ok("skip" in pairedChecks(seed, path, 5, rows)[0]);
  assert.equal(seed.actors[0].views[0].trust, 62);
  path.steps[3].inbox![0].sent = 2;
  assert.deepEqual(pairedChecks(seed, path, 5, rows), []);
  path.steps[3].inbox![0].sent = 3;
  path.scenes = [];
  assert.deepEqual(pairedChecks(seed, path, 5, rows), []);
});

test("Future and reverse private context cannot alter the same reviewed question", () => {
  const { seed, path } = fixture();
  const compare = () => pairedChecks(seed, path, 5, castDrafts(seed, path, 5));
  const before = compare();
  path.steps.push(step("reader", 6, { stress: 99 }));
  seed.actors[0].stress = 99;
  seed.actors[2].views = [{ partner: "reader", trust: 0 }];
  path.steps[0].goal!.why = "Changed private reason";
  assert.deepEqual(compare(), before);
});

test("A local edit cannot import new evidence, reverse views or another day's decisions", () => {
  const { seed, path } = fixture();
  const review = castDrafts(seed, path, 5);
  const stale = pairedChecks(seed, path, 4, review)[0];
  assert.ok("skip" in stale);
  const altered = structuredClone(review);
  altered[1].views.push({ partner: "sender", trust: 90 });
  assert.ok("skip" in pairedChecks(seed, path, 5, altered)[0]);
  review[1].leanings[0].value = 0.75;
  assert.ok("on" in pairedChecks(seed, path, 5, review)[0]);
  review[1].leanings[0].days.push(6);
  assert.ok("skip" in pairedChecks(seed, path, 5, review)[0]);
});
