import test from "node:test";
import assert from "node:assert/strict";
import { roomBrief, supportFor, type Arc } from "../../lib/characters/room";
import { motivations, playFocus } from "../../lib/characters/motivations";
import { citesPriority, takeQuestion } from "../../lib/rehearsal/take-choices";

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

test("A closing question never quotes an unrelated opening statement", () => {
  const speech =
    "I already told you the report was missing. I filed the paperwork yesterday. What do you need?";
  assert.equal(
    takeQuestion("Una", speech, "Ben"),
    "Should Ben answer this question from Una directly or turn the question back?",
  );
  assert.equal(takeQuestion("Una", speech), "Does Una want an answer to this question or a reaction?");
});

test("Only a cited commitment or stake invites a director decision, including a selected priority", () => {
  const arc: Arc = {
    today: 3,
    start: null,
    initial: undefined,
    changes: [],
    role: null,
    knowledge: [],
    beats: [
      {
        id: "c",
        day: 1,
        kind: "Commitment",
        body: "Protect the crew",
        details: { weight: 70, private: "Private reason" },
        parent_id: null,
      },
      {
        id: "s",
        day: 3,
        kind: "Stake",
        body: "The project closes",
        details: { weight: -60 },
        parent_id: "c",
      },
    ],
  };
  const sources = roomBrief(arc, 3, { voice: "Commitment (70) — incidental words" });
  assert.equal(citesPriority(supportFor(sources, [1])), false);
  assert.equal(citesPriority(supportFor(sources, [2])), true);
  assert.equal(citesPriority(supportFor(sources, [3])), true);
  assert.equal(citesPriority(supportFor(roomBrief(arc, 2, {}), [2])), false);
  const pool = motivations(arc, 3, { desires: "Be remembered" });
  for (const source of pool) {
    const cited = playFocus(pool, source)!;
    assert.equal(citesPriority([cited]), !!source.root, source.label);
  }
  assert.equal(citesPriority([]), false);
});
