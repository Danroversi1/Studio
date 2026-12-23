// Register inputs without importing or running the v4 simulation.
import { isDeepStrictEqual } from "node:util";
import { readFileSync } from "node:fs";
import { fingerprint } from "../lib/rehearsal/emergence-opening";
import { prepareOutcomes } from "./outcome-registration";
import v3 from "../benchmarks/learning-emergence-v3.json";
import control from "../benchmarks/learning-emergence-v3.control.json";

export function descriptor() {
  const files = ["benchmarks/learning-emergence-v4.md", "lib/rehearsal/dirichlet-play.ts",
    "lib/rehearsal/dirichlet-scan.ts", "lib/rehearsal/dirichlet-score.ts", "scripts/dirichlet-benchmark.ts"];
  const data = { fixture: "learning-emergence-v4", parent: v3.sha256, v3Controls: control.controls,
    source: fingerprint(files.map(file => [file,
      readFileSync(new URL("../" + file, import.meta.url), "utf8").replace(/\r\n/g, "\n")])) };
  return { ...data, sha256: fingerprint(data) };
}

export function prepareDirichlet(input: string) {
  const { inputs, registration } = prepareOutcomes(input);
  if (!isDeepStrictEqual(registration, v3)) throw Error("Source drift");
  return { inputs, pin: descriptor() };
}
