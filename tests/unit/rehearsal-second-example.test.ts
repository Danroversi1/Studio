import assert from "node:assert/strict";
import test from "node:test";
import { secondExample } from "../../lib/rehearsal/second-example";
import type { Actor, Run, Step } from "../../lib/rehearsal/types";

const person: Actor = {
  id: "a",
  name: "Sender",
  role: "supporting",
  stress: 0,
  happiness: 0,
  restStress: 0,
  restHappiness: 0,
  threshold: 60,
  rate: 10,
  scored: false,
  views: [],
  concerns: [{ id: "review", title: "Question", test: "Evidence", kind: "Fear", intensity: 40, fade: 0 }],
};
const key = (day: number, id: string) => JSON.stringify(["request", person.id, day, id]);
function setup() {
  const path: Run = { steps: [], scenes: [] };
  function add(day: number, fields: Partial<Step> = {}) {
    const s: Step = {
      actor: person.id,
      day,
      through: "2026-01-01",
      stress: 0,
      happiness: 0,
      changed: false,
      response: "",
      shift: 0,
      crossing: false,
      burden: 0,
      ...fields,
    };
    path.steps.push(s);
    return s;
  }
  function send(day: number, id: string) {
    const request = key(day, id);
    const source = add(day, {
      cue: {
        id,
        subject: "same subject",
        title: "same words",
        type: "Report",
        angle: "evaluation",
        date: "2026-01-01",
        effect: "uncertain",
        reason: "lead",
        concern: "review",
        stress: 0,
        happiness: 0,
      },
    });
    const result = add(day + 1, { labReplies: [{ request, text: "A comparison" }] });
    const action = add(day + 2, {
      dispatch: { request, kind: "share", recipient: "b", text: "Sent", why: "Private" },
    });
    return { request, source, result, action };
  }
  const first = send(1, "v1");
  const feedback = add(6, { feedback: [{ request: first.request, from: "b", sent: 5, text: "Question" }] });
  const current = send(14, "v2");
  const link = () => secondExample(path, current.action, person, "b", "review");
  return { path, add, send, first, feedback, current, link };
}

test("A distinct monitoring example can answer a specific earlier ask using only the sender's evidence", () => {
  const { first, feedback, current, link, path, add } = setup();
  assert.equal(link(), first.request);
  first.action.dispatch!.kind = "challenge";
  current.action.dispatch!.kind = "challenge";
  current.source.cue!.title = "An unrelated headline";
  feedback.feedback!.push({ ...feedback.feedback![0] });
  assert.equal(link(), first.request);
  add(7, {
    actor: "b",
    answer: { kind: "continue", sender: "a", request: first.request, text: "Private", why: "Unseen" },
  });
  add(17, { dispatch: { ...current.action.dispatch!, inReplyTo: first.request } });
  path.steps.reverse();
  assert.equal(link(), first.request);
});

test("Wrong addressee, absent personal evidence, and feedback outside the send window cannot create a link", () => {
  type Trial = ReturnType<typeof setup>;
  const edits: ((t: Trial) => void)[] = [
    (t) => {
      t.feedback.actor = "b";
    },
    (t) => {
      t.feedback.feedback![0].from = "c";
    },
    (t) => {
      t.feedback.feedback![0].request = "different";
    },
    (t) => {
      t.feedback.feedback![0].sent = t.first.action.day;
    },
    (t) => {
      t.feedback.feedback![0].sent = t.feedback.day;
    },
    (t) => {
      t.feedback.day = t.current.action.day;
    },
    (t) => {
      t.first.action.dispatch!.recipient = "c";
    },
    (t) => {
      t.current.action.dispatch!.recipient = "c";
    },
    (t) => {
      t.current.action.actor = "b";
    },
    (t) => {
      t.current.action.dispatch!.kind = "audit";
    },
    (t) => {
      t.first.action.dispatch!.kind = "withhold";
    },
    (t) => {
      t.first.source.cue!.concern = "other";
    },
    (t) => {
      t.current.source.cue!.concern = "other";
    },
    (t) => {
      delete t.first.source.cue!.angle;
    },
    (t) => {
      t.current.source.cue!.type = "Market";
    },
    (t) => {
      t.first.source.actor = "b";
    },
    (t) => {
      t.current.source.actor = "c";
    },
    (t) => {
      t.first.result.actor = "c";
    },
    (t) => {
      t.first.result.day = t.first.source.day;
    },
    (t) => {
      t.current.result.day = t.current.action.day;
    },
    (t) => {
      delete t.first.result.labReplies;
    },
    (t) => {
      delete t.current.result.labReplies;
    },
    (t) => {
      t.current.source.cue!.id = "v1";
      t.current.action.dispatch!.request = t.current.result.labReplies![0].request = key(14, "v1");
    },
  ];
  for (const edit of edits) {
    const trial = setup();
    edit(trial);
    assert.equal(trial.link(), undefined, String(edit));
  }
});

test("Ambiguous or already answered requests remain unlinked", () => {
  const { send, add, link, first } = setup();
  const another = send(7, "v3");
  add(12, { feedback: [{ request: another.request, from: "b", sent: 11, text: "Another?" }] });
  assert.equal(link(), undefined);
  another.action.dispatch!.inReplyTo = first.request;
  assert.equal(link(), another.request);
  const fulfilled = add(13, {
    dispatch: { ...another.action.dispatch!, request: "third", inReplyTo: another.request },
  });
  assert.equal(link(), undefined);
  fulfilled.dispatch!.recipient = "c";
  assert.equal(link(), another.request);
});

test("A check-in never links a later independent finding as a requested example", () => {
  const { first, feedback, link } = setup();
  const question = feedback.feedback![0];
  feedback.feedback = [{ ...question, kind: "ack", text: "I’m on it." }];
  assert.equal(link(), undefined);
  feedback.feedback.push(question);
  assert.equal(link(), first.request);
});
