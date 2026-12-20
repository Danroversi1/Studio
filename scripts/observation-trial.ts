import { readFileSync } from "node:fs";
import {
  prepareObservations,
  readSequence,
  replayObservations,
  replaySequence,
} from "../lib/rehearsal/observation-trial";

try {
  const { seed, parent, preflight, readings, output } = JSON.parse(readFileSync(0, "utf8"));
  const mode = process.argv[3] === "--neutral" ? "neutral" : "personal";
  if (process.argv[3] && process.argv[3] !== "--neutral") throw Error();
  if (seed && parent) throw Error();
  const result =
    process.argv[2] === "fresh-sequence"
      ? readSequence(seed, readings ?? [], mode)
      : process.argv[2] === "sequence"
        ? replaySequence(parent, readings ?? [], mode)
        : process.argv[2] === "prepare"
          ? prepareObservations(parent, mode)
          : process.argv[2] === "replay"
            ? replayObservations(parent, preflight, readings)
            : null;
  if (!result || (output && JSON.stringify(result) !== JSON.stringify(output))) throw Error();
  console.log(JSON.stringify(result, null, 2));
} catch {
  console.error("Replay stopped. Check the prior exchange, frozen questions and complete personal readings.");
  process.exitCode = 1;
}
