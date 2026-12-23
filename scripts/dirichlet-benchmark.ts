import { isDeepStrictEqual } from "node:util";
import { readFileSync } from "node:fs";
import { prepareDirichlet } from "./dirichlet-registration";
import { scanDirichlet } from "../lib/rehearsal/dirichlet-scan";
import { scoreDirichlet } from "../lib/rehearsal/dirichlet-score";
import expected from "../benchmarks/learning-emergence-v4.json";

try {
  const [mode, flag, ...rest] = process.argv.slice(2);
  if ((mode !== "scan" && mode !== "score") || (flag !== undefined && flag !== "--json") || rest.length)
    throw Error();
  const { inputs, pin } = prepareDirichlet(readFileSync(0, "utf8"));
  if (!isDeepStrictEqual(pin, expected)) throw Error();
  const scan = scanDirichlet(inputs), s = scan.summary;
  if (s.v3Controls !== expected.v3Controls) throw Error();
  if (mode === "scan" || !s.eligible) {
    if (flag) console.log(JSON.stringify(s, null, 2));
    else {
      console.log(s.fixture, s.mode, "·", s.calendars, "calendars ·", s.datedThreads, "dated histories");
      console.table(s.rows);
      console.table({ initiator: s.starts.supported, responder: s.answers.supported });
      console.log(s.eligible ? "Eligible for paired scoring." : "STOP · No supported lead below 0.40.");
    }
    if (mode === "score") process.exitCode = 2;
  } else {
    const result = scoreDirichlet(scan);
    if (flag) console.log(JSON.stringify(result, null, 2));
    else {
      console.log(s.fixture, "paired · v3 controls verified");
      console.table(result.cells.map(({ diagnostics, traces, ...cell }, i) => ({
        ...inputs[i].delay, ...cell, ...diagnostics, proofs: traces.length })));
      console.table(result.groups);
      console.log(result.passed + "/" + result.n, "strict with later evening · need", result.needed,
        result.pass ? "PASS" : "FAIL");
    }
    if (!result.pass) process.exitCode = 1;
  }
} catch {
  console.error("Expected scan or score, optional --json, matching opening, source and controls. No result.");
  process.exitCode = 2;
}
