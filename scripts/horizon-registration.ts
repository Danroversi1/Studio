// Input and source checks only. Do not import the horizon runner here.
import { isDeepStrictEqual } from "node:util";
import { readFileSync } from "node:fs";
import { fingerprint } from "../lib/rehearsal/emergence-opening";
import { prepareExploration } from "./exploration-registration";
import v5 from "../benchmarks/learning-emergence-v5.json";
import controls from "../benchmarks/learning-emergence-v5.control.json";
import paired from "../benchmarks/learning-emergence-v5.paired.json";

const source = (path: string) => readFileSync(new URL("../" + path, import.meta.url), "utf8").replace(/\r\n/g, "\n");

// Frozen v5 source cannot be edited to accept a parameter without invalidating
// the registration. Check the two mirrors mechanically on every invocation.
export function verifyMirrors() {
  const read = (name: string) => source("lib/rehearsal/" + name + ".ts");
  const header = 'import { days } from "./horizon-world";\n';
  const play = header + read("exploration-play").replace("day <= 30;", "day <= days;");
  const score = header + read("exploration-score").replace("d <= 30;", "d <= days;")
    .replace("function evenings(", "export function evenings(")
    .replace('from "./exploration-play"', 'from "./horizon-play"')
    .replace('import { sources, type Scan } from "./exploration-scan";',
      'import { sources } from "./exploration-scan";\nimport type { Scan } from "./horizon-scan";');
  if (play !== read("horizon-play") || score !== read("horizon-score")) throw Error("Changed v5 rule");
}

export function descriptor() {
  verifyMirrors();
  const files = ["benchmarks/learning-emergence-v6.md", "scripts/horizon-registration.ts",
    "scripts/horizon-benchmark.ts", "scripts/horizon-fingerprint.ts",
    ...["horizon-world", "horizon-play", "horizon-scan", "horizon-score", "horizon-pairs",
        "aftermath", "exchange", "retests", "retest-schedule", "decision", "director-beats", "types"]
      .map(name => "lib/rehearsal/" + name + ".ts")];
  const data = { fixture: "learning-emergence-v6", days: 60, parent: v5.sha256,
    v4Controls: v5.v4Controls, v5Controls: controls.controls, v5Paired: paired.digest,
    source: fingerprint(files.map(path => [path, source(path)])) };
  return { ...data, sha256: fingerprint(data) };
}

export function prepareHorizon(input: string) {
  const { inputs, pin } = prepareExploration(input);
  if (!isDeepStrictEqual(pin, v5)) throw Error("Source drift");
  return { inputs, pin: descriptor() };
}
