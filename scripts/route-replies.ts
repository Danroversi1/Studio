import { readFileSync } from "node:fs";
import { isDeepStrictEqual } from "node:util";
import { prepareRoutes } from "./route-registration";
import { scanRoutes } from "../lib/rehearsal/route-scan";
import { extraReplies } from "../lib/rehearsal/route-local";
import expected from "../benchmarks/learning-emergence-v2.json";

try {
  if (process.argv.length !== 2) throw Error();
  const { inputs, pin } = prepareRoutes(readFileSync(0, "utf8"));
  if (!isDeepStrictEqual(pin, expected)) throw Error();
  const { summary, runs } = scanRoutes(inputs);
  if (!summary.eligible) throw Error();
  const cells = runs.map(({ w, off }, i) => ({ group: summary.rows[i].group, local: extraReplies(w, off) }));
  console.log(JSON.stringify({ mode: "exploratory, excluded from score", controls: summary.controls, cells }, null, 2));
} catch {
  console.error("No exploratory results. Check the control gate, source and private opening.");
  process.exitCode = 2;
}
