// No simulation here. Bind the complete prior chain, literal readings, stress
// implementation and actual offline runner before observing a single control.
import { isDeepStrictEqual } from "node:util";
import { readFileSync } from "node:fs";
import { fingerprint } from "../lib/rehearsal/emergence-opening";
import { prepareDirichlet } from "./dirichlet-registration";
import v4 from "../benchmarks/learning-emergence-v4.json";
import control from "../benchmarks/learning-emergence-v4.control.json";
import records from "../benchmarks/learning-emergence-v5.proposals.json";

export function descriptor() {
  const source = (files: string[]) => fingerprint(files.map(file => [file,
    readFileSync(new URL("../" + file, import.meta.url), "utf8").replace(/\r\n/g, "\n")]));
  const data = { fixture: "learning-emergence-v5", parent: v4.sha256, v4Controls: control.controls,
    proposals: fingerprint(records),
    pressure: source(["lib/rehearsal/lapse.ts", "lib/rehearsal/learning.ts", "lib/rehearsal/exploration-sources.ts"]),
    source: source(["benchmarks/learning-emergence-v5.md", "benchmarks/learning-emergence-v5.proposals.json",
      "lib/characters/reasoning.ts", "lib/characters/reasoning-types.ts", "lib/rehearsal/emergence-opening.ts",
      "lib/rehearsal/exploration-play.ts", "lib/rehearsal/exploration-scan.ts", "lib/rehearsal/exploration-score.ts",
      "scripts/route-registration.ts", "scripts/outcome-registration.ts", "scripts/dirichlet-registration.ts",
      "scripts/exploration-registration.ts", "scripts/exploration-benchmark.ts"]) };
  return { ...data, sha256: fingerprint(data) };
}

export function prepareExploration(input: string) {
  const { inputs, pin } = prepareDirichlet(input);
  if (!isDeepStrictEqual(pin, v4)) throw Error("Source drift");
  return { inputs, pin: descriptor() };
}
