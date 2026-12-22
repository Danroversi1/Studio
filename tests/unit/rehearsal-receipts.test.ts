import assert from "node:assert/strict";
import test from "node:test";
import { exchangeReceipts } from "../../lib/rehearsal/receipts";
import type { Cue, Dispatch, Run, Step } from "../../lib/rehearsal/types";

const names = new Map([
  ["a", "Sender"],
  ["b", "Reader"],
  ["c", "Other"],
]);
const key = (who: string, version = "v1") => JSON.stringify(["request", who, 2, version]);
const request = key("a");
const privateText = { text: "private rationale", why: "unseen" };
const send = (kind: Dispatch["kind"] = "share"): Dispatch => ({
  kind,
  request,
  recipient: kind === "share" || kind === "challenge" ? "b" : undefined,
  ...privateText,
});
const answer = (kind: NonNullable<Step["answer"]>["kind"]) => ({
  request,
  sender: "a",
  kind,
  ...privateText,
});
const message = (sender: string, sent: number, version = "v1") => ({
  request: key(sender, version),
  sender,
  sent,
  text: "comparison",
  question: "director only",
});
const ask = { from: "b", sent: 10, request, text: "Please send another example." };
const report = (id = "v1"): Cue => ({
  id,
  subject: "same underlying topic",
  type: "Report",
  title: "same headline",
  date: "2026-01-01",
  reason: "private",
  concern: "private",
  effect: "uncertain",
  happiness: 0,
  stress: 0,
});

function trial() {
  const path: Run = { scenes: [], steps: [] };
  for (let day = 1; day <= 15; day++)
    for (const actor of names.keys())
      path.steps.push({
        actor,
        day,
        through: null,
        stress: 0,
        happiness: 0,
        shift: 0,
        burden: 0,
        response: "",
        changed: false,
        crossing: false,
      });
  const at = (actor: string, day: number) => path.steps.find((s) => s.actor === actor && s.day === day)!;
  at("a", 2).cue = report();
  at("a", 8).dispatch = send();
  const receipts = (day: number, actor = "a") =>
    exchangeReceipts(path, names, day).filter((r) => r.actor === actor);
  return { path, at, receipts };
}

test("Silence is a single dated observation independent of delivery and the reader's private actions", () => {
  const { path, at, receipts } = trial();
  const expected = receipts(11);
  assert.equal(expected.length, 1);
  const [r] = expected;
  assert.deepEqual([r.kind, r.actionDay, r.day, r.request], ["silence", 8, 11, request]);
  assert.equal(r.text, "Three days after sending the comparison, I have received no answer from Reader.");
  for (const day of [8, 9, 10, 12, 13]) assert.deepEqual(receipts(day), []);
  at("b", 9).inbox = [message("a", 8)];
  for (const kind of ["ask", "hold", "continue"] as const) {
    at("b", 10).answer = answer(kind);
    assert.deepEqual(receipts(11), expected);
  }
  path.steps = path.steps.filter((s) => s.actor !== "b");
  assert.deepEqual(receipts(11), expected);
  path.steps = path.steps.filter((s) => s.day !== 10);
  assert.deepEqual(receipts(11), []);
});

test("A timely ask supersedes silence. A late ask is distinct and never rewrites an earlier day", () => {
  for (const day of [10, 11, 12]) {
    const { at, receipts } = trial();
    at("a", 8).dispatch = send("challenge");
    at("a", day).feedback = Array(2).fill({ ...ask, sent: day - 1 });
    const rows = receipts(day);
    assert.equal(rows.length, 1);
    assert.equal(rows[0].kind, "ask");
    assert.equal(rows[0].text, "Reader asked me for a second example.");
    if (day < 11) assert.deepEqual(receipts(11), []);
    if (day > 11) {
      assert.equal(receipts(11)[0].kind, "silence");
      assert.notEqual(rows[0].id, receipts(11)[0].id);
    }
    at("a", 13).feedback = [ask];
    assert.deepEqual(receipts(13), []);
  }
});

test("Wrong actor, thread, send date or missing recipient cannot supply a reply", () => {
  const { at, receipts } = trial();
  at("c", 11).feedback = [ask];
  at("a", 11).feedback = [
    { ...ask, from: "c" },
    { ...ask, request: key("a", "v2") },
    { ...ask, sent: 8 },
    { ...ask, sent: 11 },
    { ...ask, sent: 12 },
  ];
  assert.equal(receipts(11)[0].kind, "silence");
  for (const recipient of [undefined, "a"]) {
    at("a", 8).dispatch = { ...send(), recipient };
    assert.deepEqual(receipts(11), []);
  }
});

test("A reader's second-example request has its own clock and needs a fresh return", () => {
  const { at, receipts } = trial();
  at("b", 9).inbox = [message("a", 8)];
  at("b", 10).answer = answer("ask");
  at("b", 12).inbox = [message("a", 8)];
  const note = { request, sent: 11, from: "a", text: "I checked again." };
  at("b", 12).notices = [
    { ...note, sent: 9 },
    { ...note, sent: 10 },
    { ...note, from: "c" },
    { ...note, request: key("a", "v2") },
  ];
  assert.deepEqual(receipts(12, "b"), []);
  assert.equal(receipts(13, "b")[0].kind, "silence");
  at("b", 13).notices = [{ ...note, sent: 12 }];
  assert.deepEqual(receipts(13, "b"), []);
});

test("Checking records only one's own time on the next day", () => {
  const { at, receipts } = trial();
  at("a", 8).dispatch = send("audit");
  assert.deepEqual(receipts(8), []);
  assert.equal(receipts(9)[0].kind, "checked");
  assert.deepEqual(receipts(10), []);
  at("b", 10).answer = answer("hold");
  assert.equal(receipts(11, "b")[0].kind, "checked");
  assert.deepEqual(receipts(11), []);
  assert.doesNotMatch(receipts(11, "b")[0].text, /private|unseen|Sender|succeeded|failed/);
});

test("A quiet choice teaches nothing until an independent copy of the exact report arrives", () => {
  for (const kind of ["withhold", "wait", "continue"] as const) {
    const { at, receipts } = trial();
    const who = kind === "continue" ? "b" : "a";
    if (kind === "continue") {
      at("b", 9).inbox = [message("a", 8)];
      at("b", 10).answer = answer(kind);
    } else at("a", 8).dispatch = send(kind);
    at("c", 2).cue = report("v2");
    at(who, 11).inbox = [message("a", 9), message("c", 10, "v2"), message("c", 10)];
    assert.deepEqual(receipts(11, who), []);
    at("c", 2).cue = report();
    at(who, 11).inbox = [message("c", 12), { ...message("c", 10), sender: "b" }];
    assert.deepEqual(receipts(11, who), []);
    at(who, 12).inbox = [message("c", 11), message("c", 11)];
    const rows = receipts(12, who);
    assert.equal(rows.length, 1);
    assert.equal(rows[0].kind, "discovery");
    assert.equal(rows[0].request, request);
    assert.doesNotMatch(rows[0].text, /withheld|hid|learned|deliberate|unseen|director|private/);
    at(who, 13).inbox = [message("c", 11)];
    assert.deepEqual(receipts(13, who), []);
  }
});

test("One incoming copy cannot reward two earlier private acts on the same version", () => {
  const { at, path, receipts } = trial();
  at("b", 2).cue = report();
  at("c", 2).cue = report();
  at("b", 6).inbox = [message("a", 5)];
  at("b", 7).answer = answer("continue");
  at("b", 8).dispatch = { ...send("withhold"), request: key("b") };
  at("b", 11).inbox = [message("c", 10)];
  assert.deepEqual(receipts(11, "b"), []);
  path.steps.reverse();
  assert.deepEqual(receipts(11, "b"), []);
  assert.deepEqual(at("b", 11).inbox, [message("c", 10)]);
  delete at("b", 8).dispatch;
  assert.equal(receipts(11, "b")[0].kind, "discovery");
});

test("A changing wait window fires once and an arrival always precedes an alert", () => {
  const { path, at } = trial();
  const window = (s: Step) => (s.stress >= 60 ? 1 : 3);
  const alerts = (day: number) => exchangeReceipts(path, names, day, window).filter((r) => r.actor === "a");
  at("a", 10).stress = 65;
  assert.deepEqual(alerts(9), []);
  assert.match(alerts(10)[0].text, /Two days after/);
  assert.deepEqual(alerts(11), []);
  at("a", 10).feedback = [{ ...ask, sent: 9 }];
  assert.deepEqual(
    alerts(10).map((r) => r.kind),
    ["ask"],
  );
  at("a", 9).stress = 60;
  assert.match(alerts(9)[0].text, /One day after/);
  assert.deepEqual(
    alerts(10).map((r) => r.kind),
    ["ask"],
  );
});

test("Updates are scoped to sender, request and timing. A later genuine question still counts once", () => {
  const { at, receipts } = trial();
  const ack = { ...ask, kind: "ack" as const, text: "I’m on it." };
  at("a", 11).feedback = [
    { ...ack, from: "c" },
    { ...ack, request: "other" },
    { ...ack, sent: 9 },
    { ...ack, sent: 11 },
  ];
  assert.equal(receipts(11)[0]?.kind, "silence");
  at("a", 11).feedback!.push(ack, ack);
  assert.deepEqual(receipts(11), []);
  at("a", 12).feedback = [{ ...ask, sent: 11 }];
  assert.equal(receipts(12)[0]?.kind, "ask");
  at("a", 13).feedback = [{ ...ask, sent: 12 }];
  assert.deepEqual(receipts(13), []);
});
