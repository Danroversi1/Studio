import { readFileSync } from "node:fs";
import { fingerprint, readOpening } from "../lib/rehearsal/emergence-opening";
import { registration, routeInputs } from "../lib/rehearsal/route-fixture";

// Hash source as LF text. No imports from the experiment runner in this file.
export function sourceFingerprint() {
  const files = ["benchmarks/learning-emergence-v2.md", "lib/characters/reasoning-pairs.ts",
    ...["engine", "intentions", "pair-encounters", "learning-benchmark", "goal-benchmark", "goal-judge",
      "emergence-scan", "route-fixture", "route-policy", "route-play", "route-scan", "route-score"]
      .map(name => "lib/rehearsal/" + name + ".ts")];
  return fingerprint(files.map(file => [file,
    readFileSync(new URL("../" + file, import.meta.url), "utf8").replace(/\r\n/g, "\n")]));
}

export function prepareRoutes(input: string) {
  const inputs = routeInputs(readOpening(input));
  return { inputs, pin: registration(inputs, sourceFingerprint()) };
}
