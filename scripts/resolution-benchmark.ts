import { readFileSync } from "node:fs";
import { isDeepStrictEqual as same } from "node:util";
import { prepareResolution } from "./resolution-registration";
import { scanResolution } from "../lib/rehearsal/resolution-scan";
import { scoreResolution } from "../lib/rehearsal/resolution-score";
import { playResolution } from "../lib/rehearsal/resolution-play";
import { report, type counts } from "../lib/rehearsal/cancellation-log";
import expected from "../benchmarks/learning-emergence-v11.json";

function activity(a: ReturnType<typeof counts>) {
  const { home1, home2, research1, research2, cancelled, datesKept } = a;
  return { home1, home2, research1, research2, cancelled, datesKept };
}

try {
  const [mode,flag,...rest] = process.argv.slice(2);
  if ((mode !== "scan" && mode !== "score") || rest.length ||
      (flag !== undefined && flag !== "--json" && flag !== "--reasons")) throw Error();
  const { inputs,pin } = prepareResolution(readFileSync(0,"utf8"));
  if (!same(pin,expected)) throw Error();
  const scans = scanResolution(inputs,pin);
  if (!same(scans.map(s => s.summary.condition),pin.conditions) || scans.some(({ summary:s }) =>
      s.days !== pin.days || s.parentAgendas !== pin.agendas || s.v10Controls !== pin.v10Controls)) throw Error();
  // Finish every control before considering any learning arm. Never pool
  // matched interventions or substitute a conditional score for the primary.
  const scores = scans.map(scan => mode === "score" && scan.summary.eligible ? scoreResolution(scan) : null);
  const primary = scores[pin.conditions.indexOf(pin.primary)];
  const summary = { fixture:pin.fixture, mode, primary:pin.primary, results:scans.map(({ summary:s },i) =>
    mode === "scan" ? s : scores[i] ?? { condition:s.condition, mode:"blocked", controls:s.controls }) };
  if (flag === "--json") console.log(JSON.stringify(summary,null,2));
  else if (flag === "--reasons") {
    const traces: ReturnType<typeof report>[] = [];
    function index(row: ReturnType<typeof report>) {
      const i = traces.findIndex(t => same(t,row));
      return i < 0 ? traces.push(row) : i+1;
    }
    const rows = scans.flatMap(({ runs,summary:s },i) => runs.map(({ w,off },j) => ({
      condition:s.condition, calendar:j+1, lab:s.rows[j].lab, control:index(report(w,off)),
      learning:scores[i] ? index(report(w,playResolution(w,true))) : undefined })));
    console.log(JSON.stringify({ rows,traces },null,2));
  } else {
    for (const [i,{ summary:s }] of scans.entries()) {
      const score = scores[i];
      console.log(s.fixture,s.condition,s.days,"days ·",s.datedThreads,"dated histories");
      console.table(s.rows.map((row,j) => ({ calendar:j+1, group:row.group, under40:row.under40,
        ...row.lab,...activity(row.activity) })));
      console.table({ initiator:s.starts.supported, responder:s.answers.supported });
      if (score) {
        console.table(score.cells.map((c,j) => ({ calendar:j+1, ...activity(c.activityOn),
          delay:c.timing.length, protection:c.protection.length, first:c.replay.firstAttendance,
          omitFirst:c.replay.withoutFirst?.firstAttendance, after:c.replay.after.finding, pass:c.pass })));
        console.log(score.passed+"/"+score.n,"strict · need",score.needed,score.pass ? "PASS" : "FAIL");
      } else console.log(s.eligible ? "Eligible for paired scoring." : "STOP · no supported lead below 0.40.");
    }
  }
  if (mode === "score") process.exitCode = !primary ? 2 : primary.pass ? 0 : 1;
} catch {
  console.error("Expected scan or score, optional --json or --reasons, registered sources and opening. No result.");
  process.exitCode = 2;
}
