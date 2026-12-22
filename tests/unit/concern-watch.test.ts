import assert from "node:assert/strict";
import test from "node:test";
import {
  replayWatch,
  watchPages,
  watchJob,
  captureBubble,
  type World,
} from "../../lib/rehearsal/concern-watch";
import { schedule, watchExercise } from "../../lib/rehearsal/watch-exchange";
import type { Practice } from "../../lib/rehearsal/report-practice";
import { date, at, fixture, fixtureTape, report } from "./standing-fixture";
const participant = (actor: string, concern: string) => ({
  actor,
  concern,
  through: 30,
  days: [1],
  source: "dated" as const,
  prior: { wait: 0, verify: 0.4 },
});
const o: Practice = {
  requester: participant("a", "mine"),
  partner: participant("b", "theirs"),
  report: "sample",
  start: 2,
  end: 30,
};
const attend = (w: World) => replayWatch(w, "a", fixtureTape(w)).attention;
test("One fresh independently available lead opens a later decision. The controls preserve the same public evidence", () => {
  const w = fixture(),
    t = fixtureTape(w),
    original = structuredClone(w);
  const on = schedule(w, t, o, true),
    off = schedule(w, t, o, false);
  assert.deepEqual(
    off.map((s) => s.day),
    [18],
  );
  assert.deepEqual(
    on.map((s) => s.day),
    [18, 25],
  );
  const r = watchExercise(o, 0, on)!;
  assert.equal(r.on.next?.[0].day, 25);
  assert.equal(r.off.next?.[0].day, 25);
  assert.equal(watchExercise(o, 0, off)!.on.next, undefined);
  assert.deepEqual(w, original);
  assert.deepEqual(watchExercise(o, 0, on), r);
  assert.equal(attend(w).filter((x) => x.verdict === "lead").length, 2);
  assert.ok(attend(w).some((x) => x.verdict === "investigate"));
  assert.ok(!attend(w).some((x) => x.development === "case-2" || x.development === "case-4"));
});
test("Moving the second publication moves the decision. No private item or unreviewed prediction opens one", () => {
  const w = fixture();
  for (const c of w.reports.filter((x) => x.item.item_id === "public-1")) {
    c.item.published_at = at(25);
    c.item.retrieved_at = at(25);
    c.recorded = at(25);
    c.run = date(25);
  }
  const t = fixtureTape(w);
  assert.deepEqual(
    schedule(w, t, o, true).map((x) => x.day),
    [18, 26],
  );
  assert.equal(watchExercise(o, 1, schedule(w, t, o, true))!.on.next?.[0].day, 26);
  w.reports = w.reports.filter((c) => c.actor !== "b" || c.item.item_id !== "public-1");
  assert.equal(schedule(w, t, o, true).length, 1);
  assert.equal(schedule(w, new Map(), o, true).length, 0);
});
test("A review binds the reader, original version, rule, source and time, with no keyword fallback", () => {
  const w = fixture(),
    t = fixtureTape(w);
  const page = watchPages(w, "a")[0];
  const job = watchJob(w, "a", page.key);
  assert.equal(job.purpose, "relevance");
  assert.deepEqual(job.parse(t.get(page.key)), { key: page.key, raw: t.get(page.key) });
  assert.throws(() => watchJob(w, "b", page.key));
  assert.ok(!JSON.stringify(job.input).includes("mine"));
  t.set(page.key, {
    rows: [{ number: 1, verdict: "lead", quote: "fabricated", question: "What happened?" }],
  });
  assert.throws(() => replayWatch(w, "a", t));
  for (const mutate of [
    (w: World) => w.raw.rules.push({ character_id: "a", when_text: "other", stress: 0, happiness: 0 }),
    (w: World) => (w.raw.actors[0].concerns[0].test = "new"),
    (w: World) => (w.project = "another"),
  ]) {
    const fresh = fixture(),
      tape = fixtureTape(fresh);
    mutate(fresh);
    assert.equal(replayWatch(fresh, "a", tape).attention.filter((s) => s.origin !== "market").length, 0);
  }
  const missing = replayWatch(w, "a", new Map());
  assert.ok(missing.unavailable > 0);
  assert.ok(missing.attention.every((s) => s.origin === "market"));
});
test("Role cutoff, capture time, story date, fade, evidence reuse and intervention-free quiet days", () => {
  const w = fixture();
  w.raw.today = date(23);
  assert.equal(attend(w).filter((e) => e.verdict === "lead").length, 1);
  w.reports[0].recorded = at(24);
  assert.equal(attend(w).filter((e) => e.verdict === "lead").length, 1); // only the recap remains
  w.raw.actors[0].concerns[0].fade = 6;
  assert.deepEqual(attend(w), []);
  const bubble = fixture();
  bubble.raw.snapshots = [
    { character_id: "a", items: [bubble.reports[0].item], run_date: date(17), updated_at: at(17) },
  ];
  bubble.reports = captureBubble("exercise", bubble.raw);
  assert.equal(attend(bubble).find((e) => e.origin === "routine")?.day, 18);
  assert.deepEqual(replayWatch(bubble, "b", fixtureTape(bubble)).attention, []);
});
test("A market is context only. Reject late imports, expired or revised terms, unlinked markets and context-only links", () => {
  const news = (w: World) => attend(w).filter((e) => e.origin === "market");
  const w = fixture();
  const signals = news(w);
  assert.ok(signals.length && signals.every((t) => t.influenced && t.through <= date(25) && t.day <= 25));
  assert.ok(signals.every((t) => t.verdict === "context" && t.deadline === date(25)));
  for (const mutate of [
    (w: World) => (w.raw.desk.links = []),
    (w: World) => (w.raw.desk.links[0].relation = "context"),
    (w: World) => (w.raw.desk.links[0].question = "changed"),
    (w: World) => (w.raw.desk.markets[0].local = false),
    (w: World) => (w.raw.desk.stakes[0].character_id = "b"),
    (w: World) => w.raw.prices.forEach((p) => (p.fetched_at = at(29))),
    (w: World) => (w.raw.desk.markets[0].paused = true),
  ]) {
    const modified = fixture();
    mutate(modified);
    assert.deepEqual(news(modified), []);
  }
});
test("The budget is shared across concerns. Stress increases attention without upgrading a tip to evidence", () => {
  const w = fixture(),
    a = w.raw.actors[0];
  w.reports = [report(a, 19, 0, "watch"), report(a, 19, 3, "watch")];
  const tape = fixtureTape(w),
    before = structuredClone(w);
  const calm = replayWatch(w, "a", tape).attention.filter((e) => e.day === 20);
  const alert = replayWatch(
    w,
    "a",
    tape,
    true,
    new Map([[20, { stress: 70, happiness: -20 }]]),
  ).attention.filter((e) => e.day === 20);
  assert.equal(calm.length, 1);
  assert.equal(alert.length, 2);
  assert.ok(alert.every((t) => t.reading === "guarded" && t.tone === "risk first"));
  assert.equal(alert.filter((t) => t.verdict === "lead").length, 1);
  assert.deepEqual(w, before);
});
