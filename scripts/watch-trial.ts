// Private replay. The synthetic articles and review labels are never network inputs.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { fixture, fixtureTape } from "../tests/unit/standing-fixture";
import { sampleSize, type Practice } from "../lib/rehearsal/report-practice";
import { replayWatch } from "../lib/rehearsal/concern-watch";
import { schedule, watchExercise } from "../lib/rehearsal/watch-exchange";
import { same } from "../lib/rehearsal/workload";

const files = [
  "scripts/watch-trial.ts",
  "docs/standing-watch.md",
  "tests/unit/standing-fixture.ts",
  ...[
    "concern-watch",
    "watch-exchange",
    "judge-batches",
    "report-practice",
    "situation-memory",
    "learning",
    "cost-trial",
    "workload",
    "silence",
    "types",
  ].map((n) => "lib/rehearsal/" + n + ".ts"),
  ...[
    "characters/concern-evidence",
    "characters/world-cues",
    "characters/influences",
    "ticker/market-stakes",
    "ticker/observatory",
    "bubbles/select",
    "knowledge/timeline",
  ].map((n) => "lib/" + n + ".ts"),
];
const hash = (s: string) => createHash("sha256").update(s).digest("hex");
function score(o: Practice) {
  const w = fixture(o),
    reviews = fixtureTape(w);
  const on = schedule(w, reviews, o, true),
    off = schedule(w, reviews, o, false);
  if (on.length !== 2 || off.length !== 1 || !same(on[0], off[0]) || on[1].day <= on[0].day + 4)
    throw Error("Missing matched opening");
  const digest = createHash("sha256");
  let primary, example;
  const shifted: number[] = [],
    isolated: number[] = [],
    returned: number[] = [],
    clear: number[] = [];
  let eligible = 0,
    opportunities = 0;
  for (let index = 0; index < sampleSize; index++) {
    const active = watchExercise(o, index, on)!,
      absent = watchExercise(o, index, off)!;
    if (
      !same(active.on.first, absent.on.first) ||
      !same(active.off.first, absent.off.first) ||
      !same(active.copies, absent.copies) ||
      absent.on.next ||
      absent.off.next ||
      !active.on.next ||
      !active.off.next ||
      active.on.next[0].draw !== active.off.next[0].draw ||
      active.on.next[0].day !== on[1].day ||
      active.off.next[0].day !== on[1].day
    )
      throw Error("Unmatched opportunity");
    opportunities++;
    const row = { index, active, absent };
    if (index === 0) primary = row;
    digest.update(JSON.stringify(row) + "\n");
    const check = active.checks.find((c) => c.role === "requester");
    if (check?.reason === "isolated") isolated.push(index);
    if ("changed" in active && typeof active.changed === "object" && active.changed.role === "requester") {
      shifted.push(index);
      if (check && "suppressed" in check && check.reason !== "tie") eligible++;
      if (active.returned && check?.reason === "isolated") {
        returned.push(index);
        if (Math.min(check.margin, active.changed.margin) >= 0.01) clear.push(index);
        if (!example) example = row;
      }
    }
  }
  const count = (ids: number[]) => ({
    paths: ids.length,
    calendars: new Set(ids.map((i) => Math.floor(i / 64))).size,
    streams: new Set(ids.map((i) => i % 64)).size,
  });
  return {
    fixture: "Synthetic news, synthetic odds and manually labeled responses. No model evaluation.",
    total: sampleSize,
    on,
    off,
    opportunities,
    requester: replayWatch(w, o.requester.actor, reviews).attention.map(({ concern, ...rest }) => rest),
    shifted: count(shifted),
    eligible,
    isolated: count(isolated),
    returned: count(returned),
    clear: count(clear),
    primary,
    example,
    ledger: digest.digest("hex"),
  };
}
try {
  const raw = readFileSync(0, "utf8"),
    opening = JSON.parse(raw).frozen;
  if (
    hash(JSON.stringify(opening.manifest)) !== opening.fingerprint ||
    opening.manifest.cases[0].copy !== false
  )
    throw Error("Wrong parent");
  const o: Practice = opening.manifest.cases[0].opening;
  const freeze = {
    parent: hash(raw),
    sources: Object.fromEntries(files.map((f) => [f, hash(readFileSync(f, "utf8"))])),
  };
  const fingerprint = hash(JSON.stringify(freeze));
  const [mode, pin] = process.argv.slice(2);
  if (mode === "freeze") console.log(JSON.stringify({ freeze, fingerprint }, null, 2));
  else if (mode === "run" && pin === fingerprint)
    console.log(JSON.stringify({ freeze, fingerprint, ...score(o) }, null, 2));
  else throw Error("Missing freeze");
} catch {
  console.error("Stopped. Check the freeze, linked records and matched paths.");
  process.exitCode = 1;
}
