import assert from "node:assert/strict";
import test from "node:test";
import { sharingFor, type Sharing } from "../../lib/rehearsal/sharing";

test("Drafts distinguish outside review from a reason to keep results private", () => {
  for (const text of [
    "An independent review is needed before launch.",
    "An independent review will check if the test succeeds only after dark.",
    "An independent review must address the internal report, not a press release.",
    "An independent review continues until the launch.",
    "Keep the internal logs intact before an independent review.",
  ]) {
    const d = sharingFor(text);
    assert.equal(d.shareable, "yes", text);
    assert.equal(d.outside, true, text);
    assert.ok(d.why.includes("“independent review”"));
  }
  const ordinary = sharingFor("Check whether it is safe only if tested.");
  assert.equal(ordinary.shareable, "yes");
  assert.equal(ordinary.outside, false);
});

test("Outside checks need a positive cue. Negative wording is visible to the director", () => {
  for (const text of [
    "Test outside work hours.",
    "Establish this is independent of timing.",
    "Only check the internal logs.",
  ]) {
    assert.equal(sharingFor(text).outside, false, text);
  }
  for (const [text, phrase] of [
    ["Do not request an independent review.", "not request an independent review"],
    ["An independent review is unnecessary.", "independent review is unnecessary"],
    ["An independent review is not required.", "independent review is not required"],
    ["There is no need for an independent review.", "no need for an independent review"],
    ["Proceed without a second opinion.", "without a second opinion"],
  ]) {
    const d = sharingFor(text);
    assert.equal(d.outside, false, phrase);
    assert.ok(d.why.includes("“" + phrase + "”"), d.why);
  }
});

test("Conditional or private information stays put, even with an outside review", () => {
  for (const [text, shareable, phrase] of [
    [
      "Keep the finding private until an independent review.",
      "conditional",
      "Keep the finding private until",
    ],
    ["An independent review is required before sharing.", "conditional", "before sharing"],
    ["Only share after an independent review.", "conditional", "share after"],
    ["Only share with the reviewer. Seek an outside review.", "conditional", "Only share"],
    ["Share with the reviewer only. Seek an outside review.", "conditional", "Share with the reviewer only"],
    ["Do not share this finding. Seek an outside opinion.", "no", "not share"],
    ["Keep the report internal. Seek a second opinion.", "no", "Keep the report internal"],
    ["This is confidential. Seek an outside review.", "no", "is confidential"],
    ["The comparison is for internal use only. Request a second opinion.", "no", "internal use only"],
  ] as const) {
    const d = sharingFor(text);
    assert.equal(d.shareable, shareable, text);
    assert.equal(d.outside, true, text);
    assert.ok(d.why.includes("“" + phrase + "”"), d.why);
  }
});

test("Kept choices supersede the draft independently, without repeating private goal text", () => {
  for (const shareable of ["yes", "conditional", "no"] as const)
    for (const outside of [true, false]) {
      const kept: Sharing = { shareable, outside };
      const { why, ...result } = sharingFor("Keep the finding private until an independent review.", kept);
      assert.deepEqual(result, kept);
      assert.match(why, /director/);
      assert.doesNotMatch(why, /private|review/);
    }
});
