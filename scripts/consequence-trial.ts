// Keep both input and output private. No provider, database or browser access.
import { readFileSync } from "node:fs";
import { prepareConsequences, replayConsequences } from "../lib/rehearsal/consequence-trial";

try {
  const mode = process.argv[2];
  const data = JSON.parse(readFileSync(0, "utf8"));
  if (mode === "prepare") {
    console.log(JSON.stringify(prepareConsequences(data.seed, data.plan), null, 2));
  } else if (mode === "replay") {
    const result = replayConsequences(data.prepared, data.replies);
    if (data.result && JSON.stringify(data.result) !== JSON.stringify(result)) throw Error("Changed result");
    console.log(JSON.stringify(result, null, 2));
  } else throw Error("Unknown mode");
} catch {
  console.error("Offline trial blocked. Check the mode, dated inputs, frozen report and observer replies.");
  process.exitCode = 1;
}
