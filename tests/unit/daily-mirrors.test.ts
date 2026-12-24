// Only the agenda, delivery and pinned cast resolver hooks can diverge from
// registered source. In particular there must be no parallel edit to scheduling,
// sampling, reward, delivery or emotional feedback rules.
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { test } from "node:test";

const read = (name: string) =>
  readFileSync(new URL("../../lib/rehearsal/" + name + ".ts", import.meta.url), "utf8").replaceAll("\r\n","\n");

test("daily mirrors differ from registered code only at the check lifecycle and cast resolver hooks", () => {
  const aftermath = read("daily-aftermath").split("\n").slice(1).join("\n")
    .replace("import { followRetests } from \"./daily-exchange\";\n", "import { followRetests } from \"./exchange\";\n");
  assert.equal(aftermath, read("aftermath"));
  const exchange = read("daily-exchange").split("\n").slice(1).join("\n")
    .replace(`import { run, type DayFlow } from "./daily-engine";
import { liveChecks } from "./live-checks";
`, "import { run, type DayFlow } from \"./engine\";\n")
    .replace(`  const topic = step.goal ?? person.concerns.find(c => c.id === fact.concern)!;
  const settings = sharingFor(topic.test, topic.sharing);
`, "  const settings = sharingFor(step.goal!.test, step.goal!.sharing);\n")
    .replace("  const checks = liveChecks(seed);\n", "")
    .replace("    checks,\n", "")
    .replace("        for (const request of today) checks?.file(request, steps.find(s => s.actor === request.actor)!);\n", "")
    .replace("          checks?.receive(step, concern, request, record.status);\n", "")
    .replace(`        const review = !goal && checks
          ? waiting.findIndex(j => checks.canReview(step, j.fact.concern, j.request)) : -1;
`, "")
    .replace(`          (!goal && review < 0) ||
          goal?.tactic === "pause" ||
`, `          !goal ||
          goal.tactic === "pause" ||
`)
    .replace("        const reply = goal ? read.findIndex((i) => i.fact.actor === actor && i.fact.day < day) : -1;\n", "        const reply = read.findIndex((i) => i.fact.actor === actor && i.fact.day < day);\n")
    .replace(`        const index = review >= 0 ? review : waiting.findIndex(
          (j) => j.fact.actor === actor && j.fact.day < day && j.fact.concern === goal?.concern,
`, `        const index = waiting.findIndex(
          (j) => j.fact.actor === actor && j.fact.day < day && j.fact.concern === goal.concern,
`);
  assert.equal(exchange, read("exchange"));
  const engine = read("daily-engine").split("\n").slice(1).join("\n")
    .replace('import { dailyCast } from "./daily-seed";\n', "")
    .replace("  const namedCastMembers = dailyCast(seed, actors);", "  const namedCastMembers = namedCast(actors);")
    .replace("  checks?: ReturnType<typeof import(\"./live-checks\").liveChecks>;\n", "")
    .replace("  checks?: DayFlow[\"checks\"],\n", "")
    .replace(`  // A lab receipt can change tomorrow's agenda, never today's evidence,
  // recovery or fear burden. Keep the concern available to later inputs.
  const finished = checks?.agenda(a.id, cue, link?.concern, mail);
  const available = finished ? active.filter(p => !finished(p.c.id)) : active;
  const { goal, changed, turn } = decide(a, s, available, day, named, cue, recalled, attentionBeforeCue, link, policy, relationships, goals);
  if (turn && s.goal && finished?.(s.goal.concern) && find(s.goal.concern))
    turn.why = "The lab comparison is complete. The wider question remains open.";
`, "  const { goal, changed, turn } = decide(a, s, active, day, named, cue, recalled, attentionBeforeCue, link, policy, relationships, goals);\n")
    .replace("        flow?.checks,\n", "");
  assert.equal(engine, read("engine"));
});
