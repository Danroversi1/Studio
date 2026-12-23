// Only validate the saved opening and hash the specification and implementation.
// Do not import the simulator or inspect any trajectory while registering.
import { isDeepStrictEqual } from "node:util";
import { readFileSync } from "node:fs";
import { fingerprint } from "../lib/rehearsal/emergence-opening";
import { prepareHorizon } from "./horizon-registration";
import v6 from "../benchmarks/learning-emergence-v6.json";
import controls from "../benchmarks/learning-emergence-v6.control.json";

export function descriptor() {
  const files = ["benchmarks/learning-emergence-v7.md", "scripts/initiative-registration.ts",
    "scripts/initiative-benchmark.ts", "scripts/initiative-fingerprint.ts",
    ...["initiative-pressure", "initiative-play", "initiative-log", "initiative-scan", "initiative-score",
        "silence", "frames"].map(name => "lib/rehearsal/" + name + ".ts")];
  const data = { fixture: "learning-emergence-v7", days: 60, parent: v6.sha256,
    v4Controls: v6.v4Controls, v5Controls: v6.v5Controls, v6Controls: controls.controls,
    agendas: controls.agendas, personalDeadlines: 0,
    source: fingerprint(files.map(path => [path,
      readFileSync(new URL("../" + path, import.meta.url), "utf8").replace(/\r\n/g, "\n")])) };
  return { ...data, sha256: fingerprint(data) };
}

export function prepareInitiative(input: string) {
  const { inputs, pin } = prepareHorizon(input);
  if (!isDeepStrictEqual(pin, v6)) throw Error("Source drift");
  return { inputs, pin: descriptor() };
}
