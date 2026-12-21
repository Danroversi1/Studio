import assert from "node:assert/strict";
import test from "node:test";
import { enact } from "../../lib/rehearsal/aftermath";
import { rehearsalRetests, retestCalendar, witnessedRequests } from "../../lib/rehearsal/retest-schedule";
import { pairedEdition, retests, thirdEdition } from "../../lib/rehearsal/retests";
import type { Actor, Exposure, Seed } from "../../lib/rehearsal/types";

function synthetic(): Seed {
  const person = (id: string): Actor => ({
    id,
    name: id,
    role: "supporting",
    stress: 0,
    happiness: 0,
    restStress: 0,
    restHappiness: 0,
    rate: 0,
    threshold: 60,
    scored: false,
    views: [],
    concerns: [
      {
        id,
        title: "Possible error",
        kind: "Fear",
        intensity: 60,
        fade: 0,
        test: "An independent review confirms the result.",
      },
    ],
  });
  const date = (day: number) => new Date(Date.UTC(2026, 0, day)).toISOString().slice(0, 10);
  const report = (actor: string, day: number, id: string): Exposure => ({
    actor,
    day,
    through: date(day),
    coverage: true,
    surveys: [],
    cues: [
      {
        id,
        subject: id,
        title: "Fictional report",
        date: date(day - (actor === "reader" ? 1 : 0)),
        concern: actor,
        type: "Report",
        reason: "Unverified",
        angle: "evaluation",
        effect: "uncertain",
        stress: 0,
        happiness: 0,
      },
    ],
  });
  return {
    actors: [person("reader"), person("partner")],
    day: 1,
    anchor: "2026-01-01",
    today: "2026-02-19",
    regions: [],
    exposures: [
      report("partner", 21, pairedEdition(7)),
      report("reader", 22, pairedEdition(7)),
      report("partner", 41, thirdEdition(0)),
      report("reader", 42, thirdEdition(0)),
    ],
  };
}

test("A stored field or report ID cannot opt the ordinary replay into the offline extension", () => {
  const seed = synthetic();
  const spoofed = { ...seed, extension: 0 };
  const ordinary = enact(seed, { paired: 7 }).path;
  assert.deepEqual(enact(spoofed, { paired: 7 }).path, ordinary);
  assert.equal(ordinary.steps.length, 60);
  const extended = enact(seed, { paired: 7, extension: 0 });
  const { path } = extended;
  assert.equal(path.steps.length, 100);
  assert.equal(path.steps.at(-1)?.day, 50);
  assert.deepEqual(
    path.steps.filter((s) => s.day <= 30),
    ordinary.steps,
  );
  assert.deepEqual(
    path.scenes.filter((s) => s.day <= 30),
    ordinary.scenes,
  );
  assert.deepEqual(witnessedRequests(seed, path), witnessedRequests(seed, ordinary));
  const [second, third] = rehearsalRetests(seed, path, 7, 0);
  assert.deepEqual(second, rehearsalRetests(seed, ordinary, 7)[0]);
  assert.equal(third.subject, thirdEdition(0));
  assert.equal(third.resolvedDay, 44);
  const [delivery] = third.deliveries;
  assert.equal(delivery.day, 44);
  const received = path.steps.find((s) => s.actor === delivery.actor && s.day === delivery.day);
  assert.equal(received?.labReplies?.[0].request, delivery.request);
  const move = extended.actions.find((a) => a.request === delivery.request && a.step.dispatch);
  assert.ok(move);
  assert.equal(move.step.day, 45);
  assert.equal(move.step.dispatch?.recipient, "partner");
  const inbox = path.steps.find((s) => s.inbox?.some((m) => m.request === delivery.request));
  assert.equal(inbox?.day, 46);
  assert.equal(inbox?.actor, "partner");
  const reply = extended.actions.find((a) => a.request === delivery.request && a.step.answer);
  assert.equal(reply?.step.day, 47);
  assert.equal(reply?.pick.seed, move.pick.seed);
  assert.equal(move.pick.seed, JSON.stringify([retestCalendar(seed), third.subject]));
  const changed = enact(seed, { paired: 7, extension: 1 });
  assert.deepEqual(
    changed.path.steps.filter((s) => s.day <= 40),
    path.steps.filter((s) => s.day <= 40),
  );
  assert.deepEqual(
    changed.path.scenes.filter((s) => s.day <= 40),
    path.scenes.filter((s) => s.day <= 40),
  );
});

test("The extension still requires an actual witness and a dated report within reach", () => {
  const seed = synthetic();
  seed.exposures = seed.exposures.filter((e) => e.day >= 41);
  const alone = { ...seed, actors: seed.actors.slice(0, 1) };
  const noWitness = enact(alone, { extension: 0 }).path;
  assert.deepEqual(witnessedRequests(alone, noWitness, 0), []);
  assert.ok(noWitness.steps.every((s) => !s.labReplies));
  for (const e of seed.exposures) e.through = "2026-02-09";
  const tooEarly = enact(seed, { extension: 0 }).path;
  assert.ok(tooEarly.steps.every((s) => !s.cue && !s.labReplies));
});

test("The third reservation binds one exact version and preserves evidence and delivery bounds", () => {
  const req = { id: "r", actor: "a", subject: thirdEdition(0), day: 101 };
  for (let extension = 0; extension < 10; extension++) {
    const first = { ...req, subject: thirdEdition(extension) };
    const late = { ...first, actor: "b", id: "b", day: 150 };
    const [record] = retests("world", 101, [first, late], undefined, extension);
    assert.equal(record.resolvedDay, 143);
    assert.deepEqual(
      record.deliveries.map((d) => [d.actor, d.day]),
      [["a", 143]],
    );
    const normal = retests("world", 101, [first])[0];
    const unreserved = retests("world", 101, [first], undefined, (extension + 1) % 10)[0];
    assert.deepEqual(unreserved, normal);
    if (normal.status === "consistent" || normal.status === "different")
      assert.equal(normal.status, record.status);
    assert.equal(retests("world", 101, [late], undefined, extension)[0].status, "pending");
  }
  assert.throws(() => retests("world", 101, [{ ...req, day: 131 }]));
  assert.throws(() => retests("world", 101, [{ ...req, day: 151 }], undefined, 0));
  assert.throws(() => retests("world", Number.MAX_SAFE_INTEGER - 30, [], undefined, 0));
  for (const n of [-1, 10, 1.5, NaN]) {
    assert.throws(() => thirdEdition(n));
    assert.throws(() => retests("world", 101, [], undefined, n));
    assert.throws(() => enact(synthetic(), { extension: n }));
  }
});
