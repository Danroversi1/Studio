import { readFileSync } from "node:fs";
import { isDeepStrictEqual } from "node:util";
import { prepareRoutes } from "./route-registration";
import { scanRoutes } from "../lib/rehearsal/route-scan";
import { scoreRoutes } from "../lib/rehearsal/route-score";
import expected from "../benchmarks/learning-emergence-v2.json";

try {
  const [mode, flag, ...rest] = process.argv.slice(2);
  if ((mode !== "scan" && mode !== "score") || (flag && flag !== "--json") || rest.length) throw Error();
  const { inputs, pin } = prepareRoutes(readFileSync(0, "utf8"));
  if (!isDeepStrictEqual(pin, expected)) throw Error();
  const scan = scanRoutes(inputs);
  const s = scan.summary;
  if (mode === "scan" || !s.eligible) {
    if (flag) console.log(JSON.stringify(s, null, 2));
    else {
      console.log(s.fixture, "control only ·", s.calendars, "calendars ·", s.histories, "with cues ·",
        s.datedThreads, "dated threads ·", s.sequences, "undated sequences");
      console.table(s.rows);
      console.log("Decisions across calendars, excluding ineligible choices. Starts and answers require earlier evidence.");
      console.table(s.totalsAcrossCalendars);
      console.log(s.eligible ? "Eligible for paired evaluation." : "STOP · No supported lead below 0.40.");
    }
    if (mode === "score") process.exitCode = 2;
  } else {
    const result = scoreRoutes(scan);
    if (flag) console.log(JSON.stringify(result, null, 2));
    else {
      console.log(result.fixture, "paired · cell results in report, research, home order (0 / +1 day)");
      console.table(result.cells.map(({ traces, ...c }, i) => ({ ...inputs[i].delay, ...c,
        later: traces.map(t => t.outcome).join(", ") || "—" })));
      console.table(result.groups);
      console.log(result.passed + "/" + result.n, "strict with later evening · need", result.needed,
        result.pass ? "PASS" : "FAIL");
    }
    if (!result.pass) process.exitCode = 1;
  }
} catch {
  console.error("Expected scan or score, optional --json, registered source and matching private opening. No result.");
  process.exitCode = 2;
}
