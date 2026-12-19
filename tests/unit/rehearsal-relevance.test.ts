import assert from "node:assert/strict";
import test from "node:test";
import type { BubbleEntry } from "../../lib/bubbles/select";
import { reports } from "../../lib/characters/concern-evidence";
import { relatedTheme } from "../../lib/rehearsal/society";
import { run } from "../../lib/rehearsal/engine";
import { makeSeed, type Raw } from "../../lib/rehearsal/sources";
import type { Actor } from "../../lib/rehearsal/types";

const date = "2026-11-20";
function actor(id: string, title: string, test: string): Actor {
  return {
    id,
    name: id,
    role: "supporting",
    stress: 0,
    happiness: 0,
    restStress: 0,
    restHappiness: 0,
    rate: 20,
    threshold: 60,
    scored: false,
    views: [],
    concerns: [{ id, title, test, kind: "Fear", intensity: 70, fade: 0 }],
  };
}
function fixture(): Raw {
  return {
    day: 1,
    anchor: date,
    today: "2026-12-19",
    regions: [],
    actors: [
      {
        ...actor(
          "A",
          "Can the claimed lithography breakthrough hold up in production?",
          "Independent reproduction of measured performance.",
        ),
        role: "protagonist",
      },
      actor(
        "B",
        "Will rival AI labs relax the release safety threshold?",
        "Standards remain intact under competitive pressure.",
      ),
    ],
    desk: { day: 1, markets: [], stakes: [], links: [] },
    influences: [],
    prices: [],
    rules: [],
    surveys: {},
    snapshots: [],
  };
}
function item(id: string, title: string, version = 1): BubbleEntry {
  return {
    item_id: id,
    key: id + ":" + version,
    version,
    title,
    source: "Daily",
    source_id: "wire",
    propose: true,
    matched: [],
    published_at: date + "T06:00:00Z",
    retrieved_at: date + "T07:00:00Z",
    url: null,
  };
}
const a = item("a", "Independent reproduction of lithography performance in factory trials");
const wrongA = item("other-a", "Independent reproduction of battery performance in factory trials");
const b = item("b", "Competitive pressure erodes artificial intelligence laboratory safety standards");
const wrongB = item("other-b", "Competitive pressure erodes forensic lab release safety standards");
function put(raw: Raw, id: string, ...items: BubbleEntry[]) {
  raw.snapshots.push({ character_id: id, run_date: date, items });
}
const cues = (raw: Raw) => makeSeed(raw).exposures.flatMap((e) => e.cues);

test("Two private feeds admit distinct dated leads and reject lookalikes on a different subject", () => {
  const raw = fixture();
  put(raw, "A", wrongA, a);
  put(raw, "B", wrongB, b);
  const seed = makeSeed(raw);
  const observed = run(seed).steps.filter((s) => s.cue);
  assert.deepEqual(
    observed.map((s) => [s.actor, s.day, s.cue!.title]),
    [
      ["B", 1, b.title],
      ["A", 2, a.title],
    ],
  );
  assert.deepEqual(
    cues(raw).map((c) => c.title),
    [a.title, b.title],
  );
  for (const { cue } of observed) {
    assert.match(cue!.reason, /resolution test/);
    assert.deepEqual([cue!.stress, cue!.happiness, cue!.effect], [0, 0, "uncertain"]);
  }
  assert.match(observed[1].cue!.reason, /lithography/);
  assert.match(observed[0].cue!.reason, /standards/);
  raw.snapshots.reverse();
  for (const s of raw.snapshots) s.character_id = s.character_id === "A" ? "B" : "A";
  assert.deepEqual(cues(raw), []);
});

test("A stale revision cannot supply a matching title for a newer edition or another person's earlier snapshot", () => {
  const raw = fixture();
  put(raw, "A", a, item("a", "Unrelated correction", 2));
  assert.deepEqual(cues(raw), []);
  put(raw, "A", item("a", a.title, 3));
  raw.snapshots[1].updated_at = "2026-11-22T01:00:00Z";
  const seen = run(makeSeed(raw)).steps.find((s) => s.cue);
  assert.equal(seen?.day, 4);
  assert.match(seen!.cue!.id, /:3$/);
  raw.snapshots[1].items[0].key = "a:1";
  assert.deepEqual(cues(raw), []);
});

test("An extra rule term must corroborate two authored matches and belong to the same person", () => {
  const raw = fixture();
  put(raw, "B", item("short", "AI safety guidelines for regulators"));
  const rule = { character_id: "A", when_text: "Regulators challenge AI standards", stress: 5, happiness: 1 };
  raw.rules = [rule];
  assert.deepEqual(cues(raw), []);
  rule.character_id = "B";
  rule.when_text = "Regulators change guidelines";
  assert.deepEqual(cues(raw), []);
  rule.when_text = "Regulators challenge AI standards";
  assert.match(cues(raw)[0].reason, /reaction rule.*regulators/);
  assert(!cues(raw)[0].reason.includes("challenge"));
});

test("An active linked stake can anchor a lead. Reject conflicting dates, claims and stale or foreign links", () => {
  const raw = fixture();
  const stake = {
    id: "stake",
    character_id: "B",
    body: "Factory union accepts contract before 2030",
    weight: 50,
    day: 1,
    name: "B",
  };
  raw.actors[1].concerns[0].stake = stake.id;
  raw.desk.stakes.push(stake);
  put(
    raw,
    "B",
    item("year", "Factory union accepts contract before 2032"),
    item("claim", "Factory union announces contract before 2030"),
    item("yes", "Factory union accepts contract before 2030"),
  );
  assert.equal(cues(raw).length, 1);
  assert.match(cues(raw)[0].id, /news:yes:/);
  assert.match(cues(raw)[0].reason, /linked stake/);
  stake.day = 2;
  assert.deepEqual(cues(raw), []);
  stake.day = 1;
  stake.character_id = "A";
  assert.deepEqual(cues(raw), []);
});

test("Manual evidence and rehearsal share keys, so an approved headline cannot reappear from a syndicate", () => {
  const raw = fixture();
  put(raw, "B", b);
  const manual = reports(raw.snapshots, date, "Competitive safety standards");
  assert.equal(cues(raw)[0].id, manual[0].key + ":1");
  raw.actors[1].concerns[0].used = [manual[0].key];
  put(raw, "B", item("reprint", b.title.toUpperCase() + "!"));
  assert.deepEqual(cues(raw), []);
  raw.snapshots = [];
  assert.deepEqual(cues(raw), []);
});

test("General AI, an announcement and an actual AGI milestone are separate leads", () => {
  const raw = fixture();
  raw.actors = [
    actor("C", "AGI passes an independent reasoning benchmark by 2030", "Publish the trial data."),
  ];
  put(
    raw,
    "C",
    item("ordinary", "AI passes an independent reasoning benchmark"),
    item("claim", "Lab claims AGI passes an independent reasoning benchmark"),
    item("target", "Artificial general intelligence passes an independent reasoning benchmark"),
  );
  const found = cues(raw);
  assert.equal(found.length, 1);
  assert.match(found[0].id, /news:target:/);
});

test("The same process and result in another field do not match the subject", () => {
  const raw = fixture();
  raw.actors[0].concerns[0].test = "An independent team reproduces performance under production conditions.";
  put(
    raw,
    "A",
    item("battery", "Independent team reproduces battery breakthrough under production conditions"),
    item("optics", "Independent team reproduces lithography breakthrough under production conditions"),
  );
  assert.deepEqual(
    cues(raw).map((c) => c.title),
    ["Independent team reproduces lithography breakthrough under production conditions"],
  );
});

test("A linked stake cannot silently relax an AGI subject check or double-count the year", () => {
  const raw = fixture();
  const c = raw.actors[1].concerns[0];
  c.title = "AGI passes the reasoning benchmark by 2030";
  c.test = "Independent evaluators check the result in 2030.";
  c.stake = "lab";
  raw.desk.stakes.push({
    id: "lab",
    character_id: "B",
    day: 1,
    body: "Laboratory opens by 2030",
    weight: 40,
    name: "B",
  });
  put(
    raw,
    "B",
    item("wrong", "AI passes the reasoning benchmark in a laboratory by 2030"),
    item("right", "AGI passes the reasoning benchmark by 2030"),
  );
  assert.deepEqual(
    cues(raw).map((c) => c.title),
    ["AGI passes the reasoning benchmark by 2030"],
  );
});

test("A previously approved story blocks other outlets for the same concern in either order", () => {
  const raw = fixture();
  const original = item("original", b.title + " - Daily");
  const reprint = item("reprint", b.title + " - Telegraph");
  put(raw, "B", original);
  const [approved] = reports(raw.snapshots, date, "Competitive safety standards");
  const concern = raw.actors[1].concerns[0];
  concern.used = [approved.key];
  raw.snapshots[0].items.push(reprint);
  assert.deepEqual(cues(raw), []);
  raw.snapshots[0].items.reverse();
  assert.deepEqual(cues(raw), []);
  raw.actors[1].concerns.push({ ...concern, id: "other", used: [] });
  assert.deepEqual(
    cues(raw).map((c) => c.concern),
    ["other"],
  );
});

test("An approved headline is remembered as its snapshot ages out without reading ahead", () => {
  const raw = fixture();
  put(raw, "B", item("original", b.title + " - Daily"));
  const [approved] = reports(raw.snapshots, date, "Competitive safety standards");
  raw.actors[1].concerns[0].used = [approved.key];
  raw.snapshots.push({
    character_id: "B",
    run_date: "2026-11-28",
    items: [item("later", b.title + " - Telegraph")],
  });
  assert.deepEqual(cues(raw), []);
  raw.snapshots[0].updated_at = "2026-11-30T00:00:00Z";
  assert.match(cues(raw)[0].id, /news:later:/);
});

test("An explicit announcement differs from a demonstration even with the same subject and year", () => {
  const raw = fixture();
  const target = "OpenAI announces AGI in public before 2030";
  raw.actors[1].concerns[0].title = target;
  put(raw, "B", item("demo", "OpenAI demonstrates AGI in public before 2030"), item("yes", target));
  assert.deepEqual(
    cues(raw).map((c) => c.title),
    [target],
  );
});

test("Opposite sides of the same deadline are different leads", () => {
  for (const [wanted, wrong] of [
    ["before", "after"],
    ["after", "before"],
    ["by", "after"],
  ]) {
    const raw = fixture();
    const target = "Factory union accepts contract " + wanted + " 2030";
    raw.actors[1].concerns[0].title = target;
    put(raw, "B", item("wrong", "Factory union accepts contract " + wrong + " 2030"), item("yes", target));
    assert.deepEqual(
      cues(raw).map((c) => c.title),
      [target],
    );
  }
});

test("Survey suggestions use only the linked stake text available to this person on the opening day", () => {
  const raw = fixture();
  const stake = { id: "stake", body: "Pay the rent", day: 1, character_id: "B", name: "B", weight: 50 };
  raw.desk.stakes.push(stake);
  raw.actors[1].concerns[0].stake = stake.id;
  const person = () => makeSeed(raw).actors[1];
  assert.equal(person().concerns[0].stake, stake.body);
  assert.deepEqual(relatedTheme(person()), { theme: "affordability", title: stake.body });
  stake.day = 2;
  assert.equal(person().concerns[0].stake, undefined);
  assert.equal(relatedTheme(person()), undefined);
  stake.day = 1;
  stake.character_id = "A";
  assert.equal(person().concerns[0].stake, undefined);
  assert.equal(relatedTheme(person()), undefined);
});
