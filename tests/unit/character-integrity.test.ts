import assert from "node:assert/strict";
import test from "node:test";
import { profileIntegrityError, withProposal } from "../../lib/characters/integrity";

const shifted = {
  writing: "As stress rises, she switches to one-word answers.",
  samples: "If writing to the team, state the date first.",
  pressure: "“Who left that door open?”\n“Check the key.”",
};

test("A sequence of shifted fields prompts review without echoing private text", () => {
  const warning = profileIntegrityError(shifted);
  assert.ok(warning);
  assert.match(warning, /How they write for an audience/);
  assert.match(warning, /Lines in their own words/);
  assert.match(warning, /Under pressure/);
  assert.doesNotMatch(warning, /door|answers|team/);
  assert.equal(profileIntegrityError({
    writing: "  UNDER STRESS, she speaks slowly.",
    samples: "Write for the local press.",
    pressure: '  "Close the gate." ',
  }), warning);
});

test("Optional fields and isolated unusual phrasing are allowed", () => {
  assert.equal(profileIntegrityError({}), null);
  for (const key of Object.keys(shifted)) {
    assert.equal(profileIntegrityError({ ...shifted, [key]: "" }), null);
  }
  assert.equal(profileIntegrityError({
    stress_voice: shifted.writing,
    writing: shifted.samples,
    samples: shifted.pressure,
    pressure: "She tests the latch and calls for help.",
  }), null);
});

test("Accept checks the proposed append including edits, preserving the prior profile", () => {
  const current = { ...shifted, pressure: "She checks the lock." };
  const proposal = { field: "pressure" as const, text: shifted.pressure };
  assert.equal(profileIntegrityError(current), null);
  assert.ok(profileIntegrityError(withProposal(current, proposal)));
  assert.ok(profileIntegrityError(withProposal(current, proposal, "   ")));
  const edited = withProposal(current, proposal, "  She heads outside.  ");
  assert.equal(profileIntegrityError(edited), null);
  assert.equal(edited.pressure, "She checks the lock.\nShe heads outside.");
  assert.equal(current.pressure, "She checks the lock.");
});

test("Proposal preview matches the stored field's character limit", () => {
  const prior = "🌱".repeat(3998);
  const next = withProposal({ samples: prior }, { field: "samples", text: "Well?" });
  assert.equal(next.samples, prior + "\nW");
});
