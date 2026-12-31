import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { trace } from "../../lib/rehearsal/uncertainty";
import { grid, arms, type runStudy } from "../../lib/rehearsal/uncertainty-score";

const read = (suffix: string) => JSON.parse(
  readFileSync("benchmarks/learning-emergence-v12." + suffix + ".json", "utf8"),
);
const { fingerprint, blocks, pressure } = read("paired") as ReturnType<typeof runStudy> & { fingerprint: string };
const audit = read("reasons");

test("the published v12 paths and the two role-only reports agree with the registration", () => {
  assert.equal(createHash("sha256").update(JSON.stringify({ blocks, pressure })).digest("hex"), fingerprint);
  assert.equal(fingerprint, audit.fingerprint);
  assert.equal(fingerprint, "ca9989721f726c01dd9defd35c3c136d89f2ad4286ff501186ea1f7e7ff3feed");
  assert.deepEqual(blocks.map(b => b.arm), arms);
  assert.equal(audit.paths.length, grid.length * arms.length);
  for (const [i, block] of blocks.entries()) {
    assert.deepEqual(block.rows.map(r => r.c), grid.map(c => ({ ...c, ...arms[i] })));
    for (const [j, row] of block.rows.entries()) {
      const replay = trace(row.c);
      assert.deepEqual(audit.paths[i * grid.length + j], JSON.parse(JSON.stringify(replay)));
      assert.deepEqual(row.outputs, replay.hops.map(h => h.received));
      assert.equal(row.atPublic, replay.audience.includes("result"));
      assert.equal(row.atChair, replay.chair.includes("result"));
    }
  }
});

test("v12 separates interrupted chains, corrected drafts, public changes and release choices", () => {
  for (const paired of pressure) {
    assert.deepEqual(paired, { peer: paired.peer, moreMissing: 8, fewerMissing: 0,
      sameCount: 4, interrupted: 6, fragile: 0 });
  }
  const [ordinary, reviewed, urgent, questioned] = blocks;
  assert.deepEqual(ordinary.rows[0].outputs, reviewed.rows[0].outputs);
  assert.equal(reviewed.rows[0].question, undefined);
  assert.equal(questioned.rows[0].question, "confidence");
  assert.equal(questioned.rows[0].peerChangedDraft, true);
  assert.deepEqual(questioned.rows[0].outputs.slice(1), urgent.rows[0].outputs.slice(1));
  assert.deepEqual(questioned.rows[0].outputs[3], ["result", "reach"]);
  assert.equal(questioned.rows.filter(r => r.peerChangedDraft).length, 7);
  assert.equal(questioned.rows.filter(r => r.peerChangedAudience || r.peerChangedChair).length, 0);
  assert.equal(reviewed.rows.filter(r => r.peerPreserved).length, 1);
  assert.ok(urgent.rows[0].decision.margin < .01);
  for (const row of blocks.flatMap(b => b.rows)) {
    assert.equal(row.peerDecision.changed, 0);
    assert.ok(row.restored.every(r => r.executive.changed === 0));
  }
});
