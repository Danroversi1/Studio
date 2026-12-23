// Read and fingerprint only. No encounter, control or learning runner here.
import { isDeepStrictEqual } from "node:util";
import { readFileSync } from "node:fs";
import { fingerprint } from "../lib/rehearsal/emergence-opening";
import { prepareInitiative } from "./initiative-registration";
import v7 from "../benchmarks/learning-emergence-v7.json";
import controls from "../benchmarks/learning-emergence-v7.control.json";

const source = (path: string) => readFileSync(new URL("../" + path, import.meta.url), "utf8").replace(/\r\n/g, "\n");

export function descriptor() {
  const original = source("lib/rehearsal/route-experience.ts");
  const book = source("lib/rehearsal/intention-book.ts");
  const scoring = original.slice(original.indexOf("function rating"), original.indexOf("export type Appointment")) +
    original.slice(original.indexOf("export function experience")).replace("booking: Appointment","booking: Booking");
  if (book.slice(book.indexOf("function rating")) !== scoring) throw Error("Changed reward or attribution");
  const files = ["benchmarks/learning-emergence-v8.md", "scripts/intention-registration.ts",
    "scripts/intention-benchmark.ts", "scripts/intention-fingerprint.ts",
    ...["intention-memory","intention-book","intention-play","intention-log","intention-scan",
        "intention-score","route-experience"].map(name => "lib/rehearsal/" + name + ".ts")];
  const data = { fixture: "learning-emergence-v8", days: 60, parent: v7.sha256,
    v4Controls: v7.v4Controls, v5Controls: v7.v5Controls, v6Controls: v7.v6Controls, v7Controls: controls.controls,
    agendas: controls.agendas, comparatorDays: 1, intentionDays: 14,
    source: fingerprint(files.map(path => [path,source(path)])) };
  return { ...data, sha256: fingerprint(data) };
}

export function prepareIntentions(input: string) {
  const { inputs, pin } = prepareInitiative(input);
  if (!isDeepStrictEqual(pin, v7)) throw Error("Source drift");
  return { inputs, pin: descriptor() };
}
