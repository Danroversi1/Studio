import assert from "node:assert/strict";
import test from "node:test";
import { relianceReview, safetyRecord, type RelianceOpportunities } from "../../lib/rehearsal/reliance";
import type { ReleaseSetup } from "../../lib/rehearsal/release-sequence";
import type { Participant } from "../../lib/rehearsal/undertaking";
import type { Run, Step } from "../../lib/rehearsal/types";

function fixture(slow = false) {
  const path: Run = { steps: [], scenes: [] };
  const step = (actor: string, day: number) => path.steps.find(s => s.actor === actor && s.day === day)!;
  for (let day = 1; day <= 22; day++)
    for (const actor of ["a", "b", "c"])
      path.steps.push({ day, actor, stress: 0, happiness: 0, through: null, burden: 0,
        response: "", changed: false, crossing: false, shift: 0 });
  const request = (id: string, day: number) => {
    step("a", day).dispatch = { kind: "share", request: id, recipient: "b", text: "", why: "" };
    step("b", day + 1).inbox = [{ request: id, sender: "a", sent: day, text: "", question: "" }];
    step("b", day + 2).answer = { kind: "hold", request: id, sender: "a", text: "", why: "" };
  };
  request("item", 3);
  request("other", 13);
  step("c", 4).cue = { id: "deadline" } as Step["cue"];
  const person = (actor: string, situation = "decision"): Participant => ({
    actor, situation,
    prior: { confront: 0.6, wait: -0.4, verify: 0.25, escalate: slow ? 0.15 : 0.6, conceal: -0.3 },
    priorities: [
      { actor, source: "goal-1", day: 1, serves: "timeliness", weight: 90 },
      { actor, source: "goal-2", day: 1, serves: "evidence", weight: 80 },
      { actor, source: "goal-3", day: 1, serves: "candor", weight: 100 },
    ],
  });
  const checker = person("b"), favor = person("b", "personal");
  checker.prior = { verify: 0.25, escalate: slow ? 0.22 : 0.18, confront: 0.18 };
  favor.prior = { verify: 0.25, wait: 0.43 };
  const setup: ReleaseSetup = {
    thread: { release: "v1", request: "item", requester: "a", checker: "b" },
    lead: "c", seed: "fixture", situation: "decision", people: [person("a"), person("c"), checker, favor],
    deadline: { origin: "actor", source: "deadline", day: 4, due: 15 },
    routes: { ask: true, advise: true, tell: true, relay: true },
    result: { release: "v1", request: "item", completed: 10, permitted: ["a", "c"], mayShowNames: true,
      dispatch: { sender: "b", sent: 10, id: "first", visible: true, to: ["a"], hidden: ["c"] },
      deliveries: [{ sender: "b", id: "first", recipient: "a", day: 11 }] },
  };
  const options: RelianceOpportunities = {
    followUp: { release: "v2", request: "other", completed: 16, permitted: ["a", "c"], mayShowNames: true,
      id: "second", day: 17, visible: true, witness: "c",
      deliveries: [{ sender: "b", id: "second", recipient: "a", day: 18 },
        { sender: "b", id: "second", recipient: "c", day: 19 }] },
    favor: { from: "a", to: "b", id: "separate", situation: "personal", sent: 17, delivered: 18 },
  };
  return { path, step, setup, options, at: (day = 23) => relianceReview(path, setup, day, options) };
}

test("Only matched safety work and authorized copies count, even without a deadline", () => {
  const { path, setup, step } = fixture();
  const at = (day: number) => safetyRecord(path, setup.thread, day, setup.result);
  assert.equal(at(3).safety.offered, undefined);
  assert.equal(at(4).safety.offered, 3);
  assert.equal(at(4).safety.received, undefined);
  assert.equal(at(5).safety.started, undefined);
  assert.equal(at(10).safety.started, 5);
  assert.equal(at(10).safety.completed, undefined);
  assert.equal(at(11).safety.completed, 10);
  assert.deepEqual(at(11).distribution?.delivered, []);
  assert.equal(at(11).requesterCopy, undefined);
  assert.deepEqual(at(12).requesterCopy?.to, ["a"]);
  assert.deepEqual(at(12).distribution?.recipients, ["a", "c"]);
  assert.deepEqual(at(12).distribution?.delivered, [{ recipient: "a", day: 11 }]);
  setup.result!.mayShowNames = false;
  assert.equal(at(12).distribution, undefined);
  assert.equal(at(12).safety.completed, 10);
  delete step("b", 4).inbox;
  assert.equal(at(12).safety.started, undefined);
  assert.equal(at(12).safety.completed, undefined);
  assert.equal(at(12).requesterCopy, undefined);
});

test("A witnessed breach can change distribution and a favor without changing review work", () => {
  const { at, setup, path } = fixture();
  const before = structuredClone({ path, setup });
  const { followUp, favor } = at();
  assert.ok(followUp.status === "decided" && favor.status === "decided");
  assert.equal(followUp.evidence.verdict, "broken");
  assert.equal(followUp.effect, -0.05);
  assert.deepEqual(followUp.on.safety, followUp.off.safety);
  assert.equal(followUp.on.safety.completed, 16);
  assert.deepEqual(followUp.on.requesterCopy?.to, ["a", "c"]);
  assert.deepEqual(followUp.off.requesterCopy?.to, ["a"]);
  assert.equal(followUp.off.distribution?.delivered.length, 1);
  assert.equal(followUp.changed, true);
  assert.equal(favor.on, false);
  assert.equal(favor.off, true);
  assert.deepEqual({ path, setup }, before);
  setup.lost = ["tell"];
  const rumor = at();
  assert.ok(rumor.followUp.status === "decided" && rumor.favor.status === "decided");
  assert.equal(rumor.reading.verdict, "possible-breach");
  assert.equal(rumor.followUp.draw, followUp.draw);
  assert.equal(rumor.followUp.effect, 0);
  assert.equal(rumor.followUp.changed, false);
  assert.equal(rumor.favor.changed, false);
});

test("A kept promise can support direct delivery without leaking private or future receipts", () => {
  const { at, options } = fixture(true);
  const { followUp } = at();
  assert.ok(followUp.status === "decided");
  assert.equal(followUp.evidence.verdict, "kept");
  assert.equal(followUp.effect, 0.05);
  assert.deepEqual(followUp.on.requesterCopy?.to, ["a"]);
  assert.deepEqual(followUp.off.requesterCopy?.to, ["a", "c"]);
  const sent = at(18).followUp;
  assert.ok(sent.status === "decided");
  assert.equal(sent.on.requesterCopy, undefined);
  assert.equal(sent.off.requesterCopy, undefined);
  options.followUp!.visible = false;
  const hidden = at().followUp;
  assert.ok(hidden.status === "decided");
  assert.equal(hidden.off.requesterCopy?.to, undefined);
});

test("Unavailable routes, missing work, absent policy and a non-offer never supply a choice", () => {
  const { at, options, setup, step } = fixture();
  options.followUp!.permitted = ["a"];
  assert.equal(at().followUp.status, "unavailable");
  options.writtenTerms = true;
  const written = at().followUp;
  assert.ok(written.status === "decided");
  assert.equal(written.on.requestedWrittenTerms, true);
  assert.deepEqual(written.on.distribution?.recipients, ["a"]);
  delete step("b", 15).answer;
  assert.equal(at().followUp.status, "unavailable");
  options.favor!.situation = setup.situation;
  assert.equal(at().favor.status, "unavailable");
  options.favor!.situation = "unrated";
  assert.equal(at().favor.status, "unavailable");
  delete options.favor;
  delete options.followUp;
  assert.equal(at().favor.status, "inapplicable");
  assert.equal(at().followUp.status, "inapplicable");
});

test("A later dispatch cannot change a decision made on its day or earlier", () => {
  const { options, at } = fixture();
  options.favor!.sent = 8;
  options.favor!.delivered = 9;
  const review = at();
  assert.equal(review.reading.verdict, "broken");
  assert.ok(review.favor.status === "decided");
  assert.equal(review.favor.day, 10);
  assert.equal(review.favor.evidence.verdict, "unknown");
  assert.equal(review.favor.effect, 0);
  assert.equal(review.favor.changed, false);
});

test("General haste, another person's goal and future candor cannot stand in for the checker's own aims", () => {
  const { at, setup, options } = fixture();
  const checker = setup.people.find(p => p.actor === "b" && p.situation === setup.situation)!;
  checker.priorities = checker.priorities.map(p => {
    if (p.serves === "evidence") return { ...p, actor: "a" };
    if (p.serves === "candor") return { ...p, day: 17 };
    return p;
  });
  assert.equal(at().followUp.status, "unavailable");
  options.favor!.id = "other";
  assert.equal(at().favor.status, "unavailable");
  options.favor!.id = "first";
  assert.equal(at().favor.status, "unavailable");
});
