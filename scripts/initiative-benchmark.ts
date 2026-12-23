import { isDeepStrictEqual } from "node:util";
import { readFileSync } from "node:fs";
import { prepareInitiative } from "./initiative-registration";
import { playInitiative } from "../lib/rehearsal/initiative-play";
import { reasons } from "../lib/rehearsal/initiative-log";
import { scanInitiative } from "../lib/rehearsal/initiative-scan";
import { scoreInitiative } from "../lib/rehearsal/initiative-score";
import expected from "../benchmarks/learning-emergence-v7.json";

try {
  const [mode, flag, ...rest] = process.argv.slice(2);
  if ((mode !== "scan" && mode !== "score") ||
      (flag !== undefined && flag !== "--json" && flag !== "--reasons") || rest.length) throw Error();
  const { inputs, pin } = prepareInitiative(readFileSync(0,"utf8"));
  if (!isDeepStrictEqual(pin,expected)) throw Error();
  const scan = scanInitiative(inputs, expected), s = scan.summary;
  if (s.v6Controls !== expected.v6Controls || s.days !== expected.days || s.agendas !== expected.agendas)
    throw Error();
  const paired = mode === "score" && s.eligible ? scoreInitiative(scan) : undefined;
  if (flag === "--json") console.log(JSON.stringify(paired ?? s, null, 2));
  else if (flag === "--reasons") {
    const rows = scan.runs.map(({ w, off },i) => ({ calendar: i+1,
      decisions: reasons(w, paired ? playInitiative(w,true) : off) }));
    console.log(JSON.stringify({ arm: paired ? "learning" : "control", rows },null,2));
  } else {
    console.log(s.fixture, s.days, "days ·", s.datedThreads, "dated histories · months 1–30 and 31–60");
    console.table(s.rows.map(({ activity, group, report, research, home, total, ties, under40 },i) =>
      ({ calendar: i+1, group, report, research, home, total, ties, under40, ...activity })));
    console.table({ initiator: s.starts.supported, responder: s.answers.supported });
    if (paired) {
      console.table(paired.cells.map((c,i) => ({ calendar: i+1, group: c.group, ...c.activityOn,
        provenDelays: c.delays.length, lessons: c.lessons, tie: c.tie, strict: c.strict, pass: c.pass })));
      console.table(paired.groups);
      console.log(paired.passed + "/" + paired.n, "strict with later evening · need", paired.needed,
        paired.pass ? "PASS" : "FAIL");
    } else console.log(s.eligible ? "Eligible for paired scoring." : "STOP · No supported lead below 0.40.");
  }
  if (mode === "score") process.exitCode = !paired ? 2 : paired.pass ? 0 : 1;
} catch {
  console.error("Expected scan or score, optional --json or --reasons, matching opening, sources and agendas. No result.");
  process.exitCode = 2;
}
