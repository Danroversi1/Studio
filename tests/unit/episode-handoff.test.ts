import assert from "node:assert/strict";
import test from "node:test";
import { appendEpisode } from "../../lib/episode-handoff";

const prior = "# EPISODE 03 — The Window\n\nINT. OFFICE - NIGHT\n\nA knock.\n";
const episode = "# EPISODE 04 — The Visitor\n\nINT. OFFICE - NIGHT\n\n[[D01 · 0–3]]\n\nThe door opens.";

test("a single Fountain block appends to the exact prior text and preserves shot notes", () => {
  const next = appendEpisode(prior, "```fountain\r\n" + episode + "\r\n```");
  assert.ok(next.ok);
  assert.equal(next.body, prior + "\n\n" + episode);
  assert.equal(appendEpisode(next.body, episode.replace("04", "4")).ok, false);
  assert.equal(appendEpisode("", episode).ok, true);
});

test("reject duplicate numbers, pasted bundles, empty scenes and oversize scripts without truncating", () => {
  for (const input of [episode.replace("04", "003"), episode + "\n\n" + prior, episode + "\n ## Episode 5 — More",
    episode + '\n{"shots":[]}', "extra text\n" + episode, "# EPISODE 04 — Title", episode.replace("04", "00")]) {
    assert.equal(appendEpisode(prior, input).ok, false, input);
  }
  const fits = "x".repeat(400000 - episode.length - 2);
  assert.equal(appendEpisode(fits, episode).ok, true);
  assert.equal(appendEpisode(fits + "x", episode).ok, false);
});
