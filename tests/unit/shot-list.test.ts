import assert from "node:assert/strict";
import { test } from "node:test";
import { parseShotList, previewShotList, SHOT_LIST_EXAMPLE } from "../../lib/storyboard/shot-list";
import { sequenceTiming } from "../../lib/storyboard/shot";

const scene = {
  title: "Episode 04 — The question",
  shots: [
    { shotNumber: "D01a", title: "A call", start: 0, end: 4, action: "She picks up.",
      cameraNotes: "Locked medium · 50 mm", notice: "Does she hesitate?", size: "medium",
      characters: ["Jo"], sound: "A click.", location: "Kitchen", dialogue: "Jo — “Hello?”", notes: "Keep the hand in frame." },
    { shotNumber: "D01b", title: "Silence", start: 4, end: 60, action: "She waits." },
  ],
};

function reject(patch: Record<string, unknown>, reason: RegExp) {
  const result = parseShotList(JSON.stringify({ ...scene, shots: [{ ...scene.shots[0], ...patch }, scene.shots[1]] }));
  assert.equal(result.ok, false);
  assert.match(result.error, reason);
}

test("the sample and ChatGPT's fenced block each produce one 60-second episode", () => {
  for (const raw of [SHOT_LIST_EXAMPLE, "```json\r\n" + JSON.stringify(scene) + "\r\n```"]) {
    const result = parseShotList(raw);
    assert.equal(result.ok, true);
    assert.deepEqual(sequenceTiming(result.shots), { totalS: 60, missing: 0, label: "about 1 min" });
  }
});

test("preserves Ep03-style timecodes, subshot order, dialogue, camera and review notes", () => {
  const result = parseShotList(JSON.stringify(scene));
  assert.equal(result.ok, true);
  assert.equal(result.title, scene.title);
  assert.deepEqual(result.shots.map(({ content }) => content.shotNumber), ["D01a", "D01b"]);
  const { title, start, end, notes, ...content } = scene.shots[0];
  assert.deepEqual(result.shots[0], { content: { ...content, durationS: end - start,
    notice: `${title} · 00–04 s · Locked medium · 50 mm. Does she hesitate?` }, notes });
  assert.equal(result.shots[1].content.dialogue, undefined);
});

test("tenths avoid subtraction drift while whole seconds remain whole", () => {
  const cuts = [0, 3.7, 3.9, 7.9, 60];
  const result = parseShotList(JSON.stringify({ title: scene.title, shots: cuts.slice(1).map((end, i) =>
    ({ ...scene.shots[0], shotNumber: "D" + i, start: cuts[i], end })) }));
  assert.equal(result.ok, true);
  assert.deepEqual(result.shots.map((s) => s.content.durationS), [3.7, 0.2, 4, 52.1]);
  assert.match(result.shots[1].content.notice!, /03\.7–03\.9 s/);
});

test("bad timing never gets corrected silently", () => {
  reject({ start: 1 }, /Shot 1.*0 seconds/);
  reject({ end: 3 }, /Shot 2.*3 seconds/);
  reject({ end: 5 }, /Shot 2.*5 seconds/);
  reject({ end: 0.1 }, /0.2 seconds/);
  reject({ end: 0.22 }, /decimal/);
  reject({ end: "4" }, /seconds/);
  assert.equal(parseShotList(JSON.stringify({ title: scene.title, shots: [scene.shots[0]] })).ok, false);
});

test("short and long drafts preview unchanged, with the exact correction needed before saving", () => {
  for (const [end, correction] of [[58.5, "Add 1.5 s"], [59.9, "Add 0.1 s"], [60.1, "Trim 0.1 s"], [62, "Trim 2 s"]] as const) {
    const raw = JSON.stringify({ ...scene, shots: [scene.shots[0], { ...scene.shots[1], end }] });
    const result = previewShotList(raw);
    assert.equal(result.ok, false);
    assert.equal(result.error, `${end} s total. ${correction} to reach 60 s before saving.`);
    assert.equal(result.preview?.shots.length, 2);
    assert.equal(result.preview?.shots[1].content.durationS, Math.round((end - 4) * 10) / 10);
    assert.deepEqual(parseShotList(raw), { ok: false, error: result.error });
  }
});

test("draft previews require valid, continuous shots, including after the one-minute mark", () => {
  const late = { ...scene.shots[0], end: 60.1 };
  for (const start of [60, 60.2, 60.11]) {
    const raw = JSON.stringify({ ...scene, shots: [late, { ...scene.shots[1], start, end: 62 }] });
    const result = previewShotList(raw);
    assert.equal(result.ok, false);
    assert.equal(result.preview, undefined);
    assert.equal(parseShotList(raw).ok, false);
  }
  const invalid = previewShotList("{");
  assert.equal(invalid.ok, false);
  assert.equal(invalid.preview, undefined);
});

test("rejects unknown fields, duplicate IDs, bad types, unsupported sizes and truncated details", () => {
  reject({ shotNumber: " d01B " }, /Duplicate/);
  reject({ action: " " }, /action/);
  reject({ action: "x".repeat(1201) }, /1200/);
  reject({ characters: [123] }, /name/);
  reject({ characters: [""] }, /name/);
  reject({ size: "random" }, /size/);
  reject({ notes: "\u0000" }, /invalid/);
  reject({ notes: "x".repeat(4001) }, /4000/);
  reject({ notice: "x".repeat(400) }, /400/);
  for (const key of ["state", "locked", "projectId", "composition", "approved", "origin", "illustration_asset_id"])
    reject({ [key]: "anything" }, /Unexpected/);
});

test("no partial import of malformed or mixed responses", () => {
  for (const raw of ["", "null", "{", "[]", "before\n" + SHOT_LIST_EXAMPLE, SHOT_LIST_EXAMPLE + "\n" + SHOT_LIST_EXAMPLE,
    JSON.stringify({ ...scene, projectId: "other" }), JSON.stringify({ title: "Episode", shots: [] }), "x".repeat(150001)]) {
    assert.equal(parseShotList(raw).ok, false);
  }
});
