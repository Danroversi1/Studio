import { readFileSync } from "node:fs";
import { isDeepStrictEqual } from "node:util";
import { prepareOutcomes } from "./outcome-registration";
import { scanOutcomes } from "../lib/rehearsal/outcome-control";
import pin from "../benchmarks/learning-emergence-v3.json";

try {
  const args = process.argv.slice(2);
  if (args.length && (args.length !== 1 || args[0] !== "--json")) throw Error();
  const { inputs, registration } = prepareOutcomes(readFileSync(0, "utf8"));
  if (!isDeepStrictEqual(pin, registration)) throw Error();
  const s = scanOutcomes(inputs);
  if (args.length) console.log(JSON.stringify(s, null, 2));
  else {
    console.log(s.fixture, s.mode, "·", s.calendars, "calendars ·", s.datedThreads, "dated groups");
    console.table(s.rows);
    console.table({ initiator: s.starts.supported, responder: s.answers.supported });
    console.log(s.eligible ? "Eligible for paired scoring." : "STOP · No supported lead strictly below 0.40.");
  }
} catch {
  console.error("Expected the registered source and private opening, with optional --json. No results.");
  process.exitCode = 2;
}
