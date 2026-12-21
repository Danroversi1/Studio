import assert from "node:assert/strict";
import test from "node:test";
import { releaseSequence, type ReleaseSetup } from "../../lib/rehearsal/release-sequence";
import type { Run, Step } from "../../lib/rehearsal/types";
import type { Participant } from "../../lib/rehearsal/undertaking";

function example(slow = false, names = ["a", "b", "c"]) {
  const [requester, checker, lead] = names;
  const thread = { release: "v1", request: "item", requester, checker };
  const path: Run = { steps: [], scenes: [] };
  const get = (actor: string, day: number) => path.steps.find(s => s.actor === actor && s.day === day)!;
  for (let day = 1; day <= 16; day++)
    for (const actor of names)
      path.steps.push({ day, actor, stress: 0, happiness: 0, through: null, burden: 0,
        response: "", changed: false, crossing: false, shift: 0 });
  get(requester, 3).dispatch = { kind: "share", recipient: checker, request: "item", text: "", why: "" };
  get(checker, 4).inbox = [{ sender: requester, request: "item", sent: 3, question: "", text: "" }];
  get(checker, 5).answer = { kind: "hold", request: "item", sender: requester, text: "", why: "" };
  get(lead, 4).cue = { id: "deadline" } as Step["cue"];
  const person = (actor: string): Participant => ({
    actor, situation: "decision",
    prior: { confront: 0.6, wait: -0.4, verify: 0.25, escalate: slow ? 0.15 : 0.6, conceal: -0.3 },
    priorities: [
      { actor, source: "goal-1", day: 1, serves: "timeliness", weight: 90 },
      { actor, source: "goal-2", day: 1, serves: "evidence", weight: 80 },
      { actor, source: "goal-3", day: 1, serves: "candor", weight: 100 },
    ],
  });
  const setup: ReleaseSetup = {
    thread, lead, seed: "fixture", situation: "decision", people: [person(requester), person(lead)],
    deadline: { origin: "actor", day: 4, due: 15, source: "deadline" },
    routes: { ask: true, advise: true, tell: true, relay: true },
    result: { release: "v1", request: "item", completed: 10, permitted: [requester, lead],
      mayShowNames: true,
      dispatch: { sender: checker, sent: 10, id: "new", visible: true, to: [requester, lead], hidden: [] },
      deliveries: [{ sender: checker, id: "new", recipient: requester, day: 11 }] },
  };
  return { setup, path, get, at: (beforeDay = 17) => releaseSequence(path, setup, beforeDay) };
}

test("An early recommendation and a later check are dated choices, not an automatic breach in the observer's mind", () => {
  const { at, setup } = example();
  const story = at();
  assert.equal(story.requester.promised, true);
  assert.equal(story.request?.origin, "actor");
  assert.equal(story.request?.day, 5);
  assert.equal(story.recommendation, 7);
  assert.equal(at(10).checker.reading.verdict, "unknown");
  assert.equal(at(11).checker.reading.verdict, "broken");
  assert.equal(at(11).requester.copy, undefined);
  assert.deepEqual(at(12).requester.copy?.to, ["a", "c"]);
  setup.lost = ["tell"];
  assert.equal(at(10).checker.reading.verdict, "unknown");
  assert.equal(at(11).checker.reading.verdict, "possible-breach");
  assert.equal(at().checker.reading.confidence, "tentative");
  setup.lost = ["tell", "advise"];
  assert.equal(at().checker.reading.verdict, "unknown");
  assert.equal(at().recommendation, 7);
});

test("An observer who is still working needs personal evidence before suspecting a breach", () => {
  const { setup, at } = example();
  setup.lost = ["tell"];
  delete setup.result;
  assert.equal(at().checker.reading.verdict, "unknown");
  setup.workLog = [{ ...setup.thread, kind: "still-unsent", observer: "b", day: 10 }];
  assert.equal(at().checker.reading.verdict, "possible-breach");
  setup.lost = ["tell", "relay"];
  assert.equal(at().checker.reading.verdict, "unknown");
});

test("A waiting actor needs their own delivered result and an available day before advising", () => {
  const { at, setup } = example(true);
  assert.equal(at(12).recommendation, undefined);
  const completed = at();
  assert.equal(completed.recommendation, 12);
  assert.equal(completed.checker.reading.verdict, "kept");
  const decisions = completed.trace.map(t => t.choice.id);
  assert.equal(new Set(decisions).size, decisions.length);
  setup.result!.deliveries = [];
  assert.equal(at().recommendation, undefined);
  assert.equal(at().checker.reading.verdict, "unknown");
  setup.result!.deliveries = [{ sender: "b", id: "new", recipient: "c", day: 11 }];
  assert.equal(at().requester.copy, undefined);
  assert.equal(at().recommendation, undefined);
});

test("A scheduled beat stays labelled, a missing or late request cannot trigger a decision", () => {
  const { get, setup, at } = example();
  delete get("c", 4).cue;
  assert.equal(at().request, undefined);
  assert.equal(at().recommendation, undefined);
  setup.deadline.origin = "director";
  assert.deepEqual(at().request, { origin: "director", source: "deadline", day: 4 });
  assert.equal(at().trace.some(t => t.kind === "ask"), false);
  setup.lost = ["ask"];
  assert.equal(at().eligibleAdvice, false);
  setup.lost = [];
  setup.deadline.due = 5;
  assert.equal(at().eligibleAdvice, false);
});

test("Private routing and missed deliveries cannot change the lead's draw or create a witnessed promise", () => {
  const { get, setup, at } = example();
  const before = at();
  delete get("b", 4).inbox;
  const lost = at();
  assert.deepEqual(lost.trace, before.trace);
  assert.equal(lost.checker.reading.verdict, "no-witnessed-promise");
  assert.deepEqual(lost.checker.records, []);
  assert.deepEqual(lost.checker.observations, []);
  setup.thread.request = "private";
  assert.deepEqual(at().trace.find(t => t.kind === "ask"), before.trace.find(t => t.kind === "ask"));
  assert.equal(at().requester.promised, false);
});

test("Offering a promise, pressing for an answer and telling a colleague can each be declined", () => {
  const { setup, at } = example();
  setup.people[0].prior.wait = 0.9;
  assert.equal(at().requester.promised, false);
  assert.equal(at().request?.day, 5);
  setup.people[1].prior.wait = 0.95;
  assert.equal(at().request, undefined);
  const other = example();
  other.setup.people[0].prior.conceal = 0.95;
  assert.equal(other.at().checker.reading.source, "hearsay");
  other.setup.people[1].prior.conceal = 0.95;
  assert.equal(other.at().checker.reading.source, "none");
});

test("A different cast uses its own dated priorities without borrowing missing actor preferences", () => {
  const { setup, at } = example(false, ["r", "s", "t"]);
  assert.equal(at().trace.some(t => t.kind === "ask" && t.choice.actor === "t"), true);
  setup.people[1].priorities = [{ actor: "r", source: "foreign", day: 1, serves: "timeliness", weight: 100 },
    { actor: "t", source: "future", day: 6, serves: "timeliness", weight: 100 }];
  assert.equal(at().request, undefined);
  setup.people = [];
  assert.equal(at().trace.length, 0);
});

test("Relative priorities can change the request without changing the draw or the evidence", () => {
  const { at, setup } = example();
  const lead = setup.people[1];
  lead.prior.confront = lead.prior.verify = 0.2;
  const fast = at();
  lead.priorities = lead.priorities.map(p => ({ ...p, weight: p.serves === "timeliness" ? 65 : p.weight }));
  const careful = at();
  const ask = (x: typeof fast) => x.trace.find(t => t.kind === "ask")!.choice;
  assert.equal(ask(fast).draw, ask(careful).draw);
  assert.equal(ask(fast).on, "confront");
  assert.equal(ask(careful).on, "verify");
  assert.equal(careful.request, undefined);
  assert.equal(careful.requester.promised, fast.requester.promised);
});

test("Without delivery or permission a copied name cannot become evidence", () => {
  const { at, setup } = example();
  setup.result!.mayShowNames = false;
  assert.equal(at().requester.copy, undefined);
  assert.equal(at().checker.records.some(r => r.kind === "first-check-dispatch"), false);
  setup.result!.dispatch.visible = false;
  assert.equal(at().requester.copy?.day, 11);
  assert.equal(at().requester.copy?.to, undefined);
  setup.result!.dispatch.id = setup.thread.request;
  assert.equal(at().requester.copy, undefined);
});

test("A prior recommendation prevents a later promise from being retroactively made", () => {
  const { at, setup, get } = example();
  delete get("a", 3).dispatch;
  get("a", 10).dispatch = { request: "item", kind: "share", recipient: "b", text: "", why: "" };
  get("b", 11).inbox = [{ request: "item", sender: "a", sent: 10, text: "", question: "" }];
  const history = at();
  assert.equal(history.recommendation, 7);
  assert.equal(history.requester.promised, false);
  assert.equal(history.checker.reading.verdict, "no-witnessed-promise");
  setup.deadline.due = 6;
  assert.equal(at().request, undefined);
});

test("A witnessed promise can stand alone without inventing a deadline or report", () => {
  const { path, setup } = example();
  const { deadline, result, ...base } = setup;
  const offer = releaseSequence(path, { ...base, routes: {
    ask: false, advise: false, relay: false, tell: false,
  } }, 17);
  assert.equal(offer.requester.promised, true);
  assert.equal(offer.request, undefined);
  assert.equal(offer.recommendation, undefined);
  assert.equal(offer.checker.reading.verdict, "unknown");
  assert.equal(offer.checker.completed, undefined);
  assert.deepEqual(offer.trace.map(s => s.kind), ["offer"]);
});

test("Only a lead's matching, dated hypothetical cue opens the choice to ask", () => {
  const { setup, get, at } = example();
  const lead = setup.lead;
  delete get(lead, 4).cue;
  setup.fictionalCue = { actor: setup.thread.requester, day: 4, source: "deadline" };
  assert.equal(at().request, undefined);
  setup.fictionalCue.actor = lead;
  assert.equal(at(5).request, undefined);
  assert.equal(at().request?.day, 5);
  setup.fictionalCue.day = 6;
  assert.equal(at().request, undefined);
});
