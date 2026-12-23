import { isDeepStrictEqual } from "node:util";
import { readFileSync } from "node:fs";
import { prepareIntentions } from "./intention-registration";
import { playIntentions } from "../lib/rehearsal/intention-play";
import { report, type counts } from "../lib/rehearsal/intention-log";
import { scanIntentions } from "../lib/rehearsal/intention-scan";
import { scoreIntentions } from "../lib/rehearsal/intention-score";
import expected from "../benchmarks/learning-emergence-v8.json";

function totals(a: ReturnType<typeof counts>) {
  const { home1, home2, research1, research2, initiated, timeProposals, accepted, deferred, mutual,
    datesKept, cancelled, unknown, used, expired } = a;
  return { home1, home2, research1, research2, initiated, timeProposals, accepted, deferred, mutual,
    datesKept, cancelled, unknown, used, expired };
}

try {
  const [mode, flag, ...rest] = process.argv.slice(2);
  if ((mode !== "scan" && mode !== "score") ||
      (flag !== undefined && flag !== "--json" && flag !== "--reasons") || rest.length) throw Error();
  const { inputs, pin } = prepareIntentions(readFileSync(0,"utf8"));
  if (!isDeepStrictEqual(pin,expected)) throw Error();
  const scan = scanIntentions(inputs, expected), s = scan.summary;
  if (s.v7Controls !== expected.v7Controls || s.days !== expected.days || s.agendas !== expected.agendas)
    throw Error();
  const paired = mode === "score" && s.eligible ? scoreIntentions(scan) : undefined;
  if (flag === "--json") console.log(JSON.stringify(paired ?? s, null, 2));
  else if (flag === "--reasons") {
    // Reuse identical traces across timing duplicates and arms. Keep the map
    // back to every calendar so comparisons remain independently checkable.
    const traces: ReturnType<typeof report>[] = [];
    function index(row: ReturnType<typeof report>) {
      const seen = traces.findIndex(t => isDeepStrictEqual(t,row));
      return seen < 0 ? traces.push(row) : seen + 1;
    }
    const rows = scan.runs.map(({ w, repair, off },i) => ({ calendar: i+1,
      repairOnly: index(report(w,repair)), control: index(report(w,off)),
      learning: paired ? index(report(w,playIntentions(w,true))) : undefined }));
    console.log(JSON.stringify({ rows, traces },null,2));
  } else {
    console.log(s.fixture, s.days, "days ·", s.datedThreads, "dated histories · months 1–30 and 31–60");
    console.log("Closure only · D+1 · descriptive");
    console.table(s.rows.map((r,i) => ({ calendar:i+1, ...totals(r.repairOnly) })));
    console.log("Closure and intentions · D+14 · control");
    console.table(s.rows.map((r,i) => ({ calendar:i+1, group:r.group, under40:r.under40, ...totals(r.activity) })));
    console.table({ initiator: s.starts.supported, responder: s.answers.supported });
    if (paired) {
      console.log("Closure and intentions · D+14 · learning");
      console.table(paired.cells.map((c,i) => ({ calendar:i+1, group:c.group, ...totals(c.activityOn),
        lessons:c.lessons, changed:c.changed, strict:c.strict, pass:c.pass })));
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
