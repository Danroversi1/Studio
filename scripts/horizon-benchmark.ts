import { isDeepStrictEqual } from "node:util";
import { readFileSync } from "node:fs";
import { prepareHorizon } from "./horizon-registration";
import { scanHorizon } from "../lib/rehearsal/horizon-scan";
import { scoreHorizon } from "../lib/rehearsal/horizon-pairs";
import expected from "../benchmarks/learning-emergence-v6.json";

try {
  const [mode, flag, ...rest] = process.argv.slice(2);
  if ((mode !== "scan" && mode !== "score") || (flag !== undefined && flag !== "--json") || rest.length)
    throw Error();
  const { inputs, pin } = prepareHorizon(readFileSync(0, "utf8"));
  if (!isDeepStrictEqual(pin, expected)) throw Error();
  const scan = scanHorizon(inputs, expected), s = scan.summary;
  if (s.v5Controls !== expected.v5Controls || s.days !== expected.days) throw Error();
  if (mode === "scan" || !s.eligible) {
    if (flag) console.log(JSON.stringify(s, null, 2));
    else {
      console.log(s.fixture, s.mode, "·", s.calendars, "calendars ·", s.datedThreads, "dated histories");
      console.table(s.rows);
      console.table(s.calendarsChecked.map(({ scoredThread, ...agenda }, i) =>
        ({ calendar: i + 1, ...agenda, lateRouteHome: scoredThread.home, lateRouteResearch: scoredThread.research })));
      console.table({ initiator: s.starts.supported, responder: s.answers.supported });
      console.table([s.starts, s.answers].map(({ twoTactics, uniqueWithinCap, laterHome, homeWithLaterHome }, i) =>
        ({ role: i ? "responder" : "initiator", twoTactics, uniqueWithinCap, laterHome, homeWithLaterHome })));
      console.log(s.eligible ? "Eligible for paired scoring." : "STOP · No supported lead below 0.40.");
    }
    if (mode === "score") process.exitCode = 2;
  } else {
    const result = scoreHorizon(scan);
    if (flag) console.log(JSON.stringify(result, null, 2));
    else {
      console.log(s.fixture, "paired · v5 controls verified");
      console.table(result.cells.map(({ diagnostics, differences, exploration, traces, ...cell }, i) => ({
        ...inputs[i].delay, ...cell, ...diagnostics, lapses: exploration.lapses, actionsChanged: differences.length, proofs: traces.length })));
      console.table(result.groups);
      console.table(result.secondHalf.map((row, i) => ({ calendar: i + 1, ...row })));
      console.log(result.passed + "/" + result.n, "strict with later evening · need", result.needed,
        result.pass ? "PASS" : "FAIL");
    }
    if (!result.pass) process.exitCode = 1;
  }
} catch {
  console.error("Expected scan or score, optional --json, matching opening, source and controls. No result.");
  process.exitCode = 2;
}
