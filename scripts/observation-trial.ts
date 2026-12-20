import { readFileSync } from "node:fs";
import { prepareObservations, replayObservations } from "../lib/rehearsal/observation-trial";

try {
  const { parent, preflight, readings, output } = JSON.parse(readFileSync(0, "utf8"));
  const result =
    process.argv[2] === "prepare"
      ? prepareObservations(parent)
      : process.argv[2] === "replay"
        ? replayObservations(parent, preflight, readings)
        : null;
  if (!result || (output && JSON.stringify(result) !== JSON.stringify(output))) throw Error();
  console.log(JSON.stringify(result, null, 2));
} catch {
  console.error("Replay stopped. Check the prior exchange, frozen questions and complete personal readings.");
  process.exitCode = 1;
}
