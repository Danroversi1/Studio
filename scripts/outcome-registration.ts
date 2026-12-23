import { isDeepStrictEqual } from "node:util";
import { readFileSync } from "node:fs";
import { fingerprint } from "../lib/rehearsal/emergence-opening";
import { prepareRoutes } from "./route-registration";
import v2 from "../benchmarks/learning-emergence-v2.json";

export function prepareOutcomes(input: string) {
  const { inputs, pin } = prepareRoutes(input);
  if (!isDeepStrictEqual(pin, v2)) throw Error("Input drift");
  const files = ["benchmarks/learning-emergence-v3.md", "lib/rehearsal/route-experience.ts",
    "lib/rehearsal/outcome-control.ts"];
  const descriptor = { fixture: "learning-emergence-v3", parent: pin.sha256,
    source: fingerprint(files.map(file => [file,
      readFileSync(new URL("../" + file, import.meta.url), "utf8").replace(/\r\n/g, "\n")])) };
  return { inputs, registration: { ...descriptor, sha256: fingerprint(descriptor) } };
}
