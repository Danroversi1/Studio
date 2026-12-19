import test from "node:test";
import assert from "node:assert/strict";
import { takeQuestion } from "../../lib/rehearsal/take-choices";

test("a solo choice quotes the performance and offers a second reading", () => {
  assert.equal(
    takeQuestion("Johnny", "  “I never\n saw the report.”  "),
    "Should Johnny play “I never saw the report.” straight or let doubt creep in?",
  );
  assert.match(
    takeQuestion("Johnny", '"Have you read it?"'),
    /want an answer to “Have you read it\?” or a reaction/,
  );
});

test("a pair choice belongs to the listener and follows the latest speaker", () => {
  assert.equal(
    takeQuestion("Armand", "Which report?", "Johnny"),
    "Should Johnny answer Armand’s “Which report?” directly or turn the question back?",
  );
  assert.equal(
    takeQuestion("Johnny", "The one you signed.", "Armand"),
    "Should Armand let Johnny’s “The one you signed.” pass or press for more?",
  );
});

test("long dialogue stays on the page with only a short excerpt in the choice", () => {
  const prompt = takeQuestion("Johnny", "I saw " + "evidence ".repeat(100) + "yesterday.");
  assert.match(prompt, /“I saw (?:evidence )+evidence…”/);
  assert.ok(prompt.length < 150);
  assert.match(takeQuestion("Johnny", "字".repeat(200), "Armand"), /this line from Johnny/);
});
